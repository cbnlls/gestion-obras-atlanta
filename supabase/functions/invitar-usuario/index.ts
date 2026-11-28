import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('Authorization');
  if (!url || !anonKey || !serviceKey || !authorization) return json({ error: 'Configuración o sesión incompleta.' }, 401);

  const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: caller, error: authError } = await callerClient.auth.getUser();
  if (authError || !caller.user) return json({ error: 'La sesión no es válida.' }, 401);
  const { data: profile, error: profileError } = await adminClient.from('perfiles').select('activo,es_administrador').eq('id', caller.user.id).maybeSingle();
  if (profileError || !profile?.activo || !profile.es_administrador) return json({ error: 'Solo el Administrador activo puede autorizar usuarios.' }, 403);

  let body: { nombre?: string; usuario?: string; correo?: string; rol?: string; obras?: string[]; activo?: boolean; contrasena?: string };
  try { body = await request.json(); } catch { return json({ error: 'Los datos de autorización no son válidos.' }, 400); }
  const nombre = String(body.nombre || '').trim();
  const usuario = String(body.usuario || '').trim().toLowerCase();
  const correo = String(body.correo || '').trim().toLowerCase();
  const contrasena = typeof body.contrasena === 'string' ? body.contrasena : '';
  const roles = ['Residente de obra', 'Supervisor', 'Solo lectura'];
  const obras = [...new Set(Array.isArray(body.obras) ? body.obras : [])];
  if (nombre.length < 2 || nombre.length > 120 || !/^[a-z0-9_.-]{3,40}$/.test(usuario) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || !roles.includes(String(body.rol)) ||
      !obras.length || obras.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) {
    return json({ error: 'Revisa nombre, usuario, correo, rol y obras asignadas.' }, 400);
  }
  if (body.rol === 'Solo lectura' && contrasena.length < 8) return json({ error: 'Asigna una contraseña de al menos 8 caracteres al usuario de Solo lectura.' }, 400);
  if (body.rol !== 'Solo lectura' && contrasena) return json({ error: 'La contraseña inicial solo se asigna a usuarios de Solo lectura.' }, 400);

  // Verifica las plazas únicas antes de crear la identidad de Google.
  if (body.rol === 'Supervisor' || body.rol === 'Residente de obra') {
    const { data: asignaciones, error: asignacionesError } = await adminClient.from('obra_usuarios')
      .select('obra_id').in('obra_id', obras).eq('rol', body.rol);
    if (asignacionesError) return json({ error: `No se pudo verificar el rol en las obras: ${asignacionesError.message}` }, 500);
    if (asignaciones?.length) {
      return json({ error: `No se puede asignar «${body.rol}»: una de las obras seleccionadas ya tiene ese rol ocupado. Cada obra admite uno solo.`, code: 'role_assignment_conflict' }, 409);
    }
  }

  const { data: perfilExistente, error: perfilLookupError } = await adminClient.from('perfiles').select('id').eq('correo', correo).maybeSingle();
  if (perfilLookupError) return json({ error: `No se pudo verificar el correo: ${perfilLookupError.message}` }, 500);
  if (perfilExistente) return json({ error: 'Ese correo ya tiene una cuenta en el sistema. Busca el usuario existente antes de volver a autorizarlo.', code: 'email_already_registered' }, 409);
  const { data: usuarioExistente, error: usuarioLookupError } = await adminClient.from('perfiles').select('id').eq('usuario', usuario).maybeSingle();
  if (usuarioLookupError) return json({ error: `No se pudo verificar el nombre de usuario: ${usuarioLookupError.message}` }, 500);
  if (usuarioExistente) return json({ error: 'Ese nombre de usuario ya existe.' }, 409);

  // La fila de autorización permite a Google Auth crear únicamente correos aprobados.
  const { error: autorizacionError } = await adminClient.from('google_accesos').insert({ correo, autorizado_por: caller.user.id });
  if (autorizacionError) return json({ error: `No se pudo autorizar el correo: ${autorizacionError.message}` }, 409);

  // Para Solo lectura se establece una clave inicial individual; los demás roles
  // reciben una clave aleatoria que no se entrega y usan Google OAuth.
  const password = body.rol === 'Solo lectura' ? contrasena : `${crypto.randomUUID()}${crypto.randomUUID()}Aa1!`;
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email: correo,
    password,
    email_confirm: true,
    user_metadata: { nombre, usuario },
  });
  if (createError || !created.user) {
    await adminClient.from('google_accesos').delete().eq('correo', correo);
    return json({ error: `No se pudo preparar el acceso de Google: ${createError?.message || 'Supabase no devolvió el usuario.'}` }, 400);
  }
  const userId = created.user.id;
  const { error: updateError } = await adminClient.from('perfiles').update({ nombre, usuario, correo, activo: body.activo === true }).eq('id', userId);
  if (!updateError) {
    const { error: assignmentError } = await adminClient.from('obra_usuarios').insert(obras.map((obra_id) => ({ obra_id, usuario_id: userId, rol: body.rol, asignado_por: caller.user.id })));
    if (!assignmentError) return json({ ok: true, userId });
    await adminClient.auth.admin.deleteUser(userId);
    await adminClient.from('google_accesos').delete().eq('correo', correo);
    return json({ error: `No se pudieron asignar las obras; se canceló la autorización: ${assignmentError.message}` }, 400);
  }
  await adminClient.auth.admin.deleteUser(userId);
  await adminClient.from('google_accesos').delete().eq('correo', correo);
  return json({ error: `No se pudo completar el perfil; se canceló la autorización: ${updateError.message}` }, 400);
});
