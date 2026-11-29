import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (request.method !== "POST") {
    return json({ error: "Método no permitido." }, 405);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authorization) {
    return json({ error: "Configuración o sesión incompleta." }, 401);
  }
  const callerClient = createClient(url, anonKey, {
    global: {
      headers: {
        Authorization: authorization,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const adminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const limpiarInvitacion = async (userId: string | null, correo: string) => {
    const errores: string[] = [];

    if (userId) {
      const { error } = await adminClient.auth.admin.deleteUser(userId);

      if (error) {
        errores.push(`No se pudo eliminar el usuario: ${error.message}`);
      }
    }

    const { error: autorizacionError } = await adminClient
      .from("google_accesos")
      .delete()
      .eq("correo", correo);

    if (autorizacionError) {
      errores.push(
        `No se pudo eliminar la autorización: ${autorizacionError.message}`,
      );
    }

    return errores;
  };
  const { data: caller, error: authError } = await callerClient.auth.getUser();
  if (authError || !caller.user) {
    return json({ error: "La sesión no es válida." }, 401);
  }
  const { data: esAdmin, error: adminError } = await callerClient.rpc(
    "es_administrador",
  );

  if (adminError || esAdmin !== true) {
    return json({
      error:
        "Solo un Administrador activo con Google autorizado puede invitar usuarios.",
    }, 403);
  }

  let body: {
    nombre?: string;
    usuario?: string;
    correo?: string;
    rol?: string;
    obras?: string[];
    activo?: boolean;
    contrasena?: string;
  };

  try {
    const parsed: unknown = await request.json();

    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return json({
        error: "El cuerpo de la solicitud debe ser un objeto JSON.",
      }, 400);
    }

    body = parsed as typeof body;
  } catch {
    return json({ error: "Los datos de autorización no son válidos." }, 400);
  }
  const nombre = String(body.nombre || "").trim();
  const usuario = String(body.usuario || "").trim().toLowerCase();
  const correo = String(body.correo || "").trim().toLowerCase();
  const contrasena = typeof body.contrasena === "string" ? body.contrasena : "";
  const roles = ["Residente de obra", "Supervisor", "Solo lectura"];
  const obras = [...new Set(Array.isArray(body.obras) ? body.obras : [])];
  if (
    nombre.length < 2 || nombre.length > 120 ||
    !/^[a-z0-9_.-]{3,40}$/.test(usuario) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) ||
    !roles.includes(String(body.rol)) ||
    !obras.length || obras.some((id) =>
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        .test(id)
    )
  ) {
    return json({
      error: "Revisa nombre, usuario, correo, rol y obras asignadas.",
    }, 400);
  }
  if (body.rol === "Solo lectura" && contrasena.length < 8) {
    return json({
      error:
        "Asigna una contraseña de al menos 8 caracteres al usuario de Solo lectura.",
    }, 400);
  }
  if (body.rol !== "Solo lectura" && contrasena) {
    return json({
      error: "La contraseña inicial solo se asigna a usuarios de Solo lectura.",
    }, 400);
  }

  // Verifica las plazas únicas antes de crear la identidad de Google.
  if (body.rol === "Supervisor" || body.rol === "Residente de obra") {
    const { data: asignaciones, error: asignacionesError } = await adminClient
      .from("obra_usuarios")
      .select("obra_id").in("obra_id", obras).eq("rol", body.rol);
    if (asignacionesError) {
      console.error("Error al verificar asignaciones:", asignacionesError);
      return json({
        error: "No se pudieron verificar las asignaciones de las obras.",
      }, 500);
    }
    if (asignaciones?.length) {
      return json({
        error:
          `No se puede asignar «${body.rol}»: una de las obras seleccionadas ya tiene ese rol ocupado. Cada obra admite uno solo.`,
        code: "role_assignment_conflict",
      }, 409);
    }
  }

  const { data: perfilExistente, error: perfilLookupError } = await adminClient
    .from("perfiles").select("id").eq("correo", correo).maybeSingle();
  if (perfilLookupError) {
    console.error("Error al verificar el correo:", perfilLookupError);
    return json(
      { error: "No se pudo verificar la disponibilidad del correo." },
      500,
    );
  }
  if (perfilExistente) {
    return json({
      error:
        "Ese correo ya tiene una cuenta en el sistema. Busca el usuario existente antes de volver a autorizarlo.",
      code: "email_already_registered",
    }, 409);
  }
  const { data: usuarioExistente, error: usuarioLookupError } =
    await adminClient.from("perfiles").select("id").eq("usuario", usuario)
      .maybeSingle();
  if (usuarioLookupError) {
    console.error(
      "Error al verificar el nombre de usuario:",
      usuarioLookupError,
    );
    return json({
      error: "No se pudo verificar la disponibilidad del nombre de usuario.",
    }, 500);
  }
  if (usuarioExistente) {
    return json({ error: "Ese nombre de usuario ya existe." }, 409);
  }

  // La fila de autorización permite a Google Auth crear únicamente correos aprobados.
  const { error: autorizacionError } = await adminClient.from("google_accesos")
    .insert({ correo, autorizado_por: caller.user.id });
  if (autorizacionError) {
    console.error("Error al registrar la autorización:", autorizacionError);
    return json({
      error: "No se pudo registrar la autorización para este correo.",
    }, 409);
  }

  // Para Solo lectura se establece una clave inicial individual; los demás roles
  // reciben una clave aleatoria que no se entrega y usan Google OAuth.
  const password = body.rol === "Solo lectura"
    ? contrasena
    : `${crypto.randomUUID()}${crypto.randomUUID()}Aa1!`;
  const { data: created, error: createError } = await adminClient.auth.admin
    .createUser({
      email: correo,
      password,
      email_confirm: true,
      user_metadata: { nombre, usuario },
    });
  if (createError || !created.user) {
    const erroresLimpieza = await limpiarInvitacion(
      created.user?.id ?? null,
      correo,
    );

    if (erroresLimpieza.length) {
      console.error(
        "Errores durante la limpieza de la invitación:",
        erroresLimpieza,
      );

      return json({
        error:
          "No se pudo crear el usuario y hubo problemas al limpiar la autorización. Revisa los registros del servidor.",
      }, 500);
    }

    console.error("Error al crear el usuario:", createError);
    return json({
      error: "No se pudo preparar el acceso del usuario.",
    }, 400);
  }
  const userId = created.user.id;
  const { error: updateError } = await adminClient.from("perfiles").update({
    nombre,
    usuario,
    correo,
    activo: body.activo === true,
  }).eq("id", userId);
  if (!updateError) {
    const { error: assignmentError } = await adminClient.from("obra_usuarios")
      .insert(
        obras.map((obra_id) => ({
          obra_id,
          usuario_id: userId,
          rol: body.rol,
          asignado_por: caller.user.id,
        })),
      );
    if (!assignmentError) return json({ ok: true, userId });

    const erroresLimpieza = await limpiarInvitacion(userId, correo);

    if (erroresLimpieza.length) {
      console.error(
        "Errores durante el rollback de asignación:",
        erroresLimpieza,
      );

      return json({
        error:
          "Falló la asignación de obras y también hubo problemas al limpiar el usuario. Revisa los registros del servidor.",
      }, 500);
    }

    console.error("Error al asignar las obras:", assignmentError);
    return json({
      error: "No se pudieron asignar las obras. Se canceló la invitación.",
    }, 400);
  }
  const erroresLimpieza = await limpiarInvitacion(userId, correo);

  if (erroresLimpieza.length) {
    console.error("Errores durante el rollback del perfil:", erroresLimpieza);

    return json({
      error:
        "Falló la actualización del perfil y también hubo problemas al limpiar el usuario. Revisa los registros del servidor.",
    }, 500);
  }

  console.error("Error al actualizar el perfil:", updateError);
  return json({
    error:
      "No se pudo completar el perfil del usuario. Se canceló la invitación.",
  }, 400);
});
