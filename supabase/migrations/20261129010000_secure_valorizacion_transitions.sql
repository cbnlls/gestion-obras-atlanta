create or replace function public.validar_transicion_valorizacion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin boolean := public.es_administrador();
  v_supervisor boolean;
  v_puede_editar boolean;
  v_next_version integer;
begin
  select exists (
    select 1
    from public.obra_usuarios ou
    join public.perfiles p
      on p.id = ou.usuario_id
     and p.activo
    where ou.obra_id = new.obra_id
      and ou.usuario_id = auth.uid()
      and ou.rol = 'Supervisor'
      and public.sesion_google_autorizada()
  ) into v_supervisor;

  v_puede_editar := public.puede_en_obra(
    new.obra_id,
    'Valorizaciones',
    'editar'
  );

  if tg_op = 'INSERT' then
    if new.estado <> 'Pendiente de revisión'
       or new.registrada_por <> auth.uid()
       or not v_puede_editar then
      raise exception 'Una valorización nueva debe ser registrada por un usuario con permiso de edición y quedar pendiente de revisión.'
        using errcode = '42501';
    end if;

    if length(btrim(new.comentario_revision)) > 300 then
      raise exception 'El comentario no puede superar los 300 caracteres.'
        using errcode = '23514';
    end if;

    select coalesce(
      max(version) filter (where estado in ('Aprobada', 'Pagada')),
      0
    ) + 1
    into v_next_version
    from public.valorizacion_versiones
    where valorizacion_id = new.valorizacion_id;

    if new.version <> v_next_version then
      raise exception 'La versión debe continuar la última versión oficial.'
        using errcode = '23514';
    end if;

    new.registrada_en := now();
    new.aprobada_por := null;
    new.aprobada_en := null;
    new.pagada_en := null;
    new.comentario_revision := '';

    return new;
  end if;

  if (new.id, new.obra_id, new.valorizacion_id, new.version)
     is distinct from
     (old.id, old.obra_id, old.valorizacion_id, old.version) then
    raise exception 'La identidad y el número de una versión no se pueden cambiar.'
      using errcode = '23514';
  end if;

  if length(btrim(new.comentario_revision)) > 300 then
    raise exception 'El comentario no puede superar los 300 caracteres.'
      using errcode = '23514';
  end if;

  if (new.vb, new.reajuste, new.deduccion,
      new.adelanto_directo, new.adelanto_materiales,
      new.fondo_garantia, new.penalidades)
     is distinct from
     (old.vb, old.reajuste, old.deduccion,
      old.adelanto_directo, old.adelanto_materiales,
      old.fondo_garantia, old.penalidades)
     and not v_puede_editar then
    raise exception 'No tienes permiso para editar esta valorización.'
      using errcode = '42501';
  end if;

-- Al marcar como pagada, conservar el comentario de aprobación.
if old.estado = 'Aprobada' and new.estado = 'Pagada' then
  new.comentario_revision := old.comentario_revision;
end if;

  if old.estado in ('Aprobada', 'Pagada') then
    if (new.vb, new.reajuste, new.deduccion,
        new.adelanto_directo, new.adelanto_materiales,
        new.fondo_garantia, new.penalidades,
        new.version, new.comentario_revision)
       is distinct from
       (old.vb, old.reajuste, old.deduccion,
        old.adelanto_directo, old.adelanto_materiales,
        old.fondo_garantia, old.penalidades,
        old.version, old.comentario_revision) then
      raise exception 'Una versión aprobada o pagada es inmutable; registra una nueva versión.'
        using errcode = '23514';
    end if;
  end if;

if new.estado = old.estado then
    if old.estado in ('Aprobada', 'Pagada') then
      null;
    elsif old.estado = 'Devuelta' then
      raise exception 'Una valorización devuelta debe reenviarse para revisión.'
        using errcode = '23514';
    elsif not v_puede_editar then
      raise exception 'Solo un usuario con permiso de edición puede modificar una versión pendiente.'
        using errcode = '42501';
    else
      new.comentario_revision := old.comentario_revision;
    end if;

  elsif new.estado = 'Aprobada' then
    if not (v_admin or v_supervisor) then
      raise exception 'Solo Supervisor o Administrador pueden aprobar.'
        using errcode = '42501';
    end if;

    if old.estado <> 'Pendiente de revisión' then
      raise exception 'Solo se puede aprobar una valorización pendiente.'
        using errcode = '23514';
    end if;

    if not v_admin and old.registrada_por = auth.uid() then
      raise exception 'No puedes aprobar una valorización registrada por ti.'
        using errcode = '42501';
    end if;

    new.aprobada_por := auth.uid();
    new.aprobada_en := now();

  elsif new.estado = 'Devuelta' then
    if not (v_admin or v_supervisor)
       or old.estado <> 'Pendiente de revisión' then
      raise exception 'Solo Supervisor o Administrador pueden devolver una valorización pendiente.'
        using errcode = '42501';
    end if;

    if not v_admin and old.registrada_por = auth.uid() then
      raise exception 'No puedes devolverte una valorización registrada por ti.'
        using errcode = '42501';
    end if;

    if length(btrim(new.comentario_revision)) = 0 then
      raise exception 'Debes indicar el motivo de la devolución.'
        using errcode = '23514';
    end if;

  elsif new.estado = 'Pagada' then
    if not (v_admin or v_supervisor)
       or old.estado <> 'Aprobada' then
      raise exception 'Solo Supervisor o Administrador pueden marcar como pagada una valorización aprobada.'
        using errcode = '42501';
    end if;

    new.pagada_en := now();

  elsif new.estado = 'Pendiente de revisión' then
    if old.estado <> 'Devuelta' or not v_puede_editar then
      raise exception 'Solo un usuario con permiso de edición puede reenviar una valorización devuelta.'
        using errcode = '42501';
    end if;

    new.registrada_por := auth.uid();
    new.registrada_en := now();
    new.aprobada_por := null;
    new.aprobada_en := null;
    new.pagada_en := null;
    new.comentario_revision := '';

  else
    raise exception 'Transición de estado no permitida.'
      using errcode = '23514';
  end if;

if new.estado = 'Pendiente de revisión'
   and old.estado = 'Devuelta' then
  new.registrada_por := auth.uid();
  new.registrada_en := now();
else
  new.registrada_por := old.registrada_por;
  new.registrada_en := old.registrada_en;
end if;

  if old.estado in ('Aprobada', 'Pagada') then
    new.aprobada_por := old.aprobada_por;
    new.aprobada_en := old.aprobada_en;
  elsif new.estado <> 'Aprobada' then
    new.aprobada_por := null;
    new.aprobada_en := null;
  end if;

if old.estado = 'Pagada' then
    new.pagada_en := old.pagada_en;
elsif new.estado <> 'Pagada' then
    new.pagada_en := old.pagada_en;
end if;

  return new;
end;
$$;


create or replace function public.crear_valorizacion_con_version(
  p_obra_id uuid,
  p_periodo date,
  p_dias integer,
  p_version integer,
  p_vb numeric,
  p_reajuste numeric,
  p_deduccion numeric,
  p_adelanto_directo numeric,
  p_adelanto_materiales numeric,
  p_fondo_garantia numeric,
  p_penalidades numeric
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_valorizacion_id uuid;
  v_usuario_id uuid := auth.uid();
begin
  if v_usuario_id is null then
    raise exception 'Debes iniciar sesión para registrar una valorización.'
      using errcode = '42501';
  end if;

  insert into public.valorizaciones (
    obra_id,
    periodo,
    dias,
    creada_por
  )
  values (
    p_obra_id,
    p_periodo,
    p_dias,
    v_usuario_id
  )
  returning id into v_valorizacion_id;

  insert into public.valorizacion_versiones (
    obra_id,
    valorizacion_id,
    version,
    vb,
    reajuste,
    deduccion,
    adelanto_directo,
    adelanto_materiales,
    fondo_garantia,
    penalidades,
    estado,
    comentario_revision,
    registrada_por
  )
  values (
    p_obra_id,
    v_valorizacion_id,
    p_version,
    p_vb,
    p_reajuste,
    p_deduccion,
    p_adelanto_directo,
    p_adelanto_materiales,
    p_fondo_garantia,
    p_penalidades,
    'Pendiente de revisión',
    '',
    v_usuario_id
  );

  return v_valorizacion_id;
end;
$$;

revoke all on function public.crear_valorizacion_con_version(
  uuid, date, integer, integer, numeric, numeric, numeric,
  numeric, numeric, numeric, numeric
) from public, anon, authenticated;

grant execute on function public.crear_valorizacion_con_version(
  uuid, date, integer, integer, numeric, numeric, numeric,
  numeric, numeric, numeric, numeric
) to authenticated;

-- Las versiones de valorización no se eliminan individualmente.
drop policy if exists val_versiones_borrado
on public.valorizacion_versiones;

-- La actualización requiere permisos válidos y sesión Google para supervisores.
drop policy if exists val_versiones_edicion
on public.valorizacion_versiones;

create policy val_versiones_edicion
on public.valorizacion_versiones
for update
to authenticated
using (
  public.puede_en_obra(obra_id, 'Valorizaciones', 'editar')
  or (
    public.sesion_google_autorizada()
    and exists (
      select 1
      from public.obra_usuarios ou
      join public.perfiles p
        on p.id = ou.usuario_id
       and p.activo
      where ou.obra_id = valorizacion_versiones.obra_id
        and ou.usuario_id = auth.uid()
        and ou.rol = 'Supervisor'
    )
  )
  or public.es_administrador()
)
with check (
  public.puede_en_obra(obra_id, 'Valorizaciones', 'editar')
  or (
    public.sesion_google_autorizada()
    and exists (
      select 1
      from public.obra_usuarios ou
      join public.perfiles p
        on p.id = ou.usuario_id
       and p.activo
      where ou.obra_id = valorizacion_versiones.obra_id
        and ou.usuario_id = auth.uid()
        and ou.rol = 'Supervisor'
    )
  )
  or public.es_administrador()
);

-- La auditoría es de solo lectura para los clientes.
revoke insert, update, delete
on table public.auditoria
from anon, authenticated;

-- Los clientes tampoco necesitan acceso directo a su secuencia.
revoke usage, select
on sequence public.auditoria_id_seq
from anon, authenticated;