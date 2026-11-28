-- Gestión de obras: esquema inicial para Supabase/PostgreSQL.
-- Ejecutar en una instancia Supabase nueva. No migra automáticamente localStorage.

begin;

create extension if not exists pgcrypto;

-- ── Perfiles y permisos ─────────────────────────────────────────────────────
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 2 and 120),
  usuario text not null unique check (usuario = lower(trim(usuario)) and length(usuario) between 3 and 40),
  correo text not null unique check (correo = lower(trim(correo))),
  activo boolean not null default false,
  es_administrador boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index perfiles_un_solo_administrador on public.perfiles ((es_administrador)) where es_administrador;

create table public.permisos_rol (
  rol text not null check (rol in ('Residente de obra', 'Supervisor', 'Solo lectura')),
  modulo text not null check (modulo in ('Ficha técnica', 'Valorizaciones', 'Avance físico', 'Calendario de obra', 'Aprobar calendario', 'Mano de obra', 'Cartas de fianza', 'Usuarios y roles')),
  nivel text not null check (nivel in ('N', 'V', 'E')),
  actualizado_por uuid references public.perfiles(id) on delete set null,
  actualizado_en timestamptz not null default now(),
  primary key (rol, modulo)
);

insert into public.permisos_rol (rol, modulo, nivel) values
('Residente de obra','Ficha técnica','E'), ('Supervisor','Ficha técnica','V'), ('Solo lectura','Ficha técnica','V'),
('Residente de obra','Valorizaciones','E'), ('Supervisor','Valorizaciones','V'), ('Solo lectura','Valorizaciones','V'),
('Residente de obra','Avance físico','E'), ('Supervisor','Avance físico','E'), ('Solo lectura','Avance físico','V'),
('Residente de obra','Calendario de obra','E'), ('Supervisor','Calendario de obra','E'), ('Solo lectura','Calendario de obra','V'),
('Residente de obra','Aprobar calendario','N'), ('Supervisor','Aprobar calendario','E'), ('Solo lectura','Aprobar calendario','N'),
('Residente de obra','Mano de obra','E'), ('Supervisor','Mano de obra','E'), ('Solo lectura','Mano de obra','V'),
('Residente de obra','Cartas de fianza','E'), ('Supervisor','Cartas de fianza','E'), ('Solo lectura','Cartas de fianza','V'),
('Residente de obra','Usuarios y roles','N'), ('Supervisor','Usuarios y roles','N'), ('Solo lectura','Usuarios y roles','N');

-- ── Obras y asignación por obra ────────────────────────────────────────────
create table public.obras (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 2 and 200),
  contrato text not null,
  entidad text not null,
  ruc_entidad text not null default '',
  contratista text not null,
  monto numeric(16,2) not null check (monto >= 0),
  sistema text not null check (sistema in ('Precios unitarios', 'Suma alzada', 'Esquema mixto')),
  adelanto_pct numeric(7,4) not null default 0 check (adelanto_pct between 0 and 100),
  plazo_dias integer not null check (plazo_dias > 0),
  fecha_inicio date not null,
  estado text not null check (estado in ('Por iniciar', 'En ejecución', 'Culminada')),
  creada_por uuid not null references public.perfiles(id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (contrato)
);

create table public.obra_usuarios (
  obra_id uuid not null references public.obras(id) on delete cascade,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  rol text not null check (rol in ('Residente de obra', 'Supervisor', 'Solo lectura')),
  asignado_por uuid not null references public.perfiles(id),
  asignado_en timestamptz not null default now(),
  primary key (obra_id, usuario_id)
);
create unique index obra_un_residente on public.obra_usuarios (obra_id) where rol = 'Residente de obra';
create unique index obra_un_supervisor on public.obra_usuarios (obra_id) where rol = 'Supervisor';
create index obra_usuarios_usuario_idx on public.obra_usuarios (usuario_id, obra_id);

create table public.ampliaciones_plazo (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  dias integer not null check (dias > 0),
  motivo text not null check (length(trim(motivo)) between 3 and 2000),
  fecha date not null default current_date,
  estado text not null default 'Registrada',
  creado_por uuid not null references public.perfiles(id),
  creado_en timestamptz not null default now()
);

-- ── Calendario valorizado y avance ─────────────────────────────────────────
create table public.calendario_versiones (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  numero integer not null check (numero > 0),
  estado text not null check (estado in ('Borrador', 'Presentado', 'Aprobado')),
  comentario text not null default '',
  creado_por uuid not null references public.perfiles(id),
  creado_en timestamptz not null default now(),
  presentado_en timestamptz,
  aprobado_por uuid references public.perfiles(id),
  aprobado_en timestamptz,
  unique (obra_id, numero),
  unique (obra_id, id),
  check ((estado <> 'Aprobado') or (aprobado_por is not null and aprobado_en is not null))
);
create unique index calendario_una_version_borrador on public.calendario_versiones (obra_id) where estado = 'Borrador';

create table public.calendario_items (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  version_id uuid not null,
  codigo text not null,
  tipo text not null check (tipo in ('cap', 'sub', 'par')),
  descripcion text not null,
  unidad text,
  metrado numeric(16,4) check (metrado is null or metrado >= 0),
  precio_unitario numeric(16,4) check (precio_unitario is null or precio_unitario >= 0),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  foreign key (obra_id, version_id) references public.calendario_versiones(obra_id, id) on delete cascade,
  unique (version_id, codigo),
  unique (obra_id, version_id, id),
  check ((tipo = 'par' and unidad is not null and metrado is not null and precio_unitario is not null) or tipo <> 'par')
);
create index calendario_items_obra_version_idx on public.calendario_items (obra_id, version_id, orden);

create table public.calendario_meses (
  obra_id uuid not null,
  version_id uuid not null,
  item_id uuid not null,
  periodo date not null check (extract(day from periodo) = 1),
  monto numeric(16,2) not null check (monto >= 0),
  primary key (item_id, periodo),
  foreign key (obra_id, version_id) references public.calendario_versiones(obra_id, id) on delete cascade,
  foreign key (obra_id, version_id, item_id) references public.calendario_items(obra_id, version_id, id) on delete cascade
);

create table public.avance_programado (
  obra_id uuid not null references public.obras(id) on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  monto numeric(16,2) not null check (monto >= 0),
  actualizado_por uuid not null references public.perfiles(id),
  actualizado_en timestamptz not null default now(),
  primary key (obra_id, periodo)
);

-- Copia inmutable de lo que quedó aprobado como línea base del calendario.
create table public.calendario_lineas_base (
  obra_id uuid not null,
  version_id uuid not null,
  plazo_vigente_dias integer not null check (plazo_vigente_dias > 0),
  aprobado_por uuid not null references public.perfiles(id),
  aprobado_en timestamptz not null default now(),
  primary key (obra_id, version_id),
  foreign key (obra_id, version_id) references public.calendario_versiones(obra_id, id) on delete cascade
);
create table public.calendario_avance_base (
  obra_id uuid not null,
  version_id uuid not null,
  periodo date not null check (extract(day from periodo) = 1),
  monto numeric(16,2) not null check (monto >= 0),
  primary key (obra_id, version_id, periodo),
  foreign key (obra_id, version_id) references public.calendario_lineas_base(obra_id, version_id) on delete cascade
);

-- ── Valorizaciones: cabecera, propuestas/versiones y aprobaciones ───────────
create table public.valorizaciones (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  dias integer not null check (dias > 0),
  version_actual integer not null default 1 check (version_actual > 0),
  version_oficial integer,
  creada_por uuid not null references public.perfiles(id),
  creada_en timestamptz not null default now(),
  unique (obra_id, periodo),
  unique (obra_id, id)
);

create table public.valorizacion_versiones (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  valorizacion_id uuid not null,
  version integer not null check (version > 0),
  vb numeric(16,2) not null check (vb >= 0),
  reajuste numeric(16,2) not null default 0,
  deduccion numeric(16,2) not null default 0,
  adelanto_directo numeric(16,2) not null default 0,
  adelanto_materiales numeric(16,2) not null default 0,
  fondo_garantia numeric(16,2) not null default 0,
  penalidades numeric(16,2) not null default 0,
  estado text not null check (estado in ('Pendiente de revisión', 'Devuelta', 'Aprobada', 'Pagada')),
  comentario_revision text not null default '',
  registrada_por uuid not null references public.perfiles(id),
  registrada_en timestamptz not null default now(),
  aprobada_por uuid references public.perfiles(id),
  aprobada_en timestamptz,
  pagada_en timestamptz,
  unique (valorizacion_id, version),
  unique (obra_id, valorizacion_id, id),
  foreign key (obra_id, valorizacion_id) references public.valorizaciones(obra_id, id) on delete cascade,
  check ((estado not in ('Aprobada', 'Pagada')) or (aprobada_por is not null and aprobada_en is not null))
);
-- version_actual y version_oficial se validan en la operación transaccional de valorización;
-- se mantienen como punteros para que leer el expediente no requiera reconstruir el historial.
create index valorizacion_versiones_obra_idx on public.valorizacion_versiones (obra_id, valorizacion_id, version desc);

-- ── Planillas mensuales y pagos: no se registra asistencia ─────────────────
create table public.planillas (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  estado text not null default 'Borrador' check (estado in ('Borrador', 'Cerrada')),
  observacion text not null default '',
  creada_por uuid not null references public.perfiles(id),
  creada_en timestamptz not null default now(),
  cerrada_por uuid references public.perfiles(id),
  cerrada_en timestamptz,
  unique (obra_id, periodo),
  unique (obra_id, id),
  check ((estado <> 'Cerrada') or (cerrada_por is not null and cerrada_en is not null))
);

create table public.planilla_detalles (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  planilla_id uuid not null,
  trabajador_id uuid not null,
  monto_planilla numeric(16,2) not null check (monto_planilla >= 0),
  observacion text not null default '',
  creado_en timestamptz not null default now(),
  foreign key (obra_id, planilla_id) references public.planillas(obra_id, id) on delete cascade,
  unique (planilla_id, trabajador_id),
  unique (planilla_id, id)
);

create table public.trabajadores (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 2 and 160),
  dni text not null check (dni ~ '^[0-9]{8}$'),
  cargo text not null,
  categoria text not null check (categoria in ('Peón', 'Oficial', 'Operario', 'Personal técnico')),
  fecha_ingreso date not null,
  fecha_cese date,
  pago_mensual_referencial numeric(16,2) not null check (pago_mensual_referencial >= 0),
  tipo_contrato text not null check (tipo_contrato in ('Por obra', 'Plazo fijo', 'Por servicio')),
  motivo_cese text check (motivo_cese is null or motivo_cese in ('Término de contrato', 'Renuncia', 'Fin de obra', 'Otro')),
  creado_por uuid not null references public.perfiles(id),
  creado_en timestamptz not null default now(),
  unique (obra_id, dni),
  unique (obra_id, id),
  check (fecha_cese is null or fecha_cese >= fecha_ingreso)
);
alter table public.planilla_detalles add constraint planilla_detalle_trabajador_fk
  foreign key (obra_id, trabajador_id) references public.trabajadores(obra_id, id) on delete restrict;

create table public.pagos_personal (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  planilla_id uuid not null,
  planilla_detalle_id uuid not null,
  fecha_pago date not null,
  monto numeric(16,2) not null check (monto > 0),
  observacion text not null default '',
  registrado_por uuid not null references public.perfiles(id),
  registrado_en timestamptz not null default now(),
  foreign key (obra_id, planilla_id) references public.planillas(obra_id, id) on delete cascade,
  foreign key (planilla_id, planilla_detalle_id) references public.planilla_detalles(planilla_id, id) on delete cascade
);
create index pagos_personal_obra_fecha_idx on public.pagos_personal (obra_id, fecha_pago);

-- ── Cartas de fianza y metadatos de archivos (binarios en Storage) ─────────
create table public.cartas_fianza (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  numero text not null,
  tipo text not null check (tipo in ('Fiel cumplimiento', 'Adelanto directo', 'Adelanto para materiales')),
  banco text not null,
  monto numeric(16,2) not null check (monto >= 0),
  fecha_emision date not null,
  fecha_vencimiento date not null,
  sustituida_por uuid references public.cartas_fianza(id) on delete set null,
  creada_por uuid not null references public.perfiles(id),
  creada_en timestamptz not null default now(),
  unique (obra_id, numero),
  unique (obra_id, id),
  check (fecha_vencimiento >= fecha_emision),
  check (sustituida_por is null or sustituida_por <> id)
);

create table public.carta_archivos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  carta_id uuid not null,
  ruta_storage text not null unique,
  nombre_archivo text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  bytes bigint not null check (bytes > 0 and bytes <= 20971520),
  subido_por uuid not null references public.perfiles(id),
  subido_en timestamptz not null default now(),
  foreign key (obra_id, carta_id) references public.cartas_fianza(obra_id, id) on delete cascade
);

-- ── Auditoría append-only ──────────────────────────────────────────────────
create table public.auditoria (
  id bigint generated always as identity primary key,
  actor_id uuid references public.perfiles(id) on delete set null,
  obra_id uuid references public.obras(id) on delete set null,
  modulo text not null,
  tabla text not null,
  registro_id text not null,
  accion text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  antes jsonb,
  despues jsonb,
  ocurrido_en timestamptz not null default clock_timestamp()
);
create index auditoria_obra_fecha_idx on public.auditoria (obra_id, ocurrido_en desc);
create index auditoria_actor_fecha_idx on public.auditoria (actor_id, ocurrido_en desc);

create or replace function public.registrar_auditoria() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_id text;
  v_obra uuid;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  v_id := coalesce(v_row->>'id', v_row->>'codigo', v_row->>'periodo',
    case tg_table_name
      when 'obra_usuarios' then concat_ws(':', v_row->>'obra_id', v_row->>'usuario_id')
      when 'permisos_rol' then concat_ws(':', v_row->>'rol', v_row->>'modulo')
      when 'calendario_meses' then concat_ws(':', v_row->>'item_id', v_row->>'periodo')
      when 'avance_programado' then concat_ws(':', v_row->>'obra_id', v_row->>'periodo')
      else 'registro'
    end);
  if nullif(v_row->>'obra_id', '') is not null then v_obra := (v_row->>'obra_id')::uuid;
  elsif tg_table_name = 'obras' then v_obra := (v_row->>'id')::uuid; end if;
  insert into public.auditoria (actor_id, obra_id, modulo, tabla, registro_id, accion, antes, despues)
  values (auth.uid(), v_obra, tg_argv[0], tg_table_name, v_id, tg_op, v_old, v_new);
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create or replace function public.sincronizar_perfil_auth() returns trigger
language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare
  v_email text;
  v_nombre text;
  v_usuario text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_nombre := coalesce(new.raw_user_meta_data->>'nombre', new.raw_user_meta_data->>'full_name', split_part(v_email, '@', 1));
  v_usuario := lower(trim(coalesce(new.raw_user_meta_data->>'usuario', split_part(v_email, '@', 1) || '_' || left(new.id::text, 6))));
  insert into public.perfiles (id, nombre, usuario, correo, activo)
  values (new.id, left(v_nombre, 120), left(v_usuario, 40), v_email, false)
  on conflict (id) do update set correo = excluded.correo, actualizado_en = now();
  return new;
end;
$$;
create trigger auth_user_profile after insert or update of email on auth.users
  for each row execute function public.sincronizar_perfil_auth();

-- Funciones de autorización usadas por RLS. Administrador único con acceso global.
create or replace function public.es_administrador() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.perfiles p where p.id = auth.uid() and p.activo and p.es_administrador)
$$;

create or replace function public.puede_en_obra(p_obra uuid, p_modulo text, p_accion text default 'ver') returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.es_administrador() or exists (
    select 1 from public.obra_usuarios ou
    join public.perfiles p on p.id = ou.usuario_id and p.activo
    join public.permisos_rol pr on pr.rol = ou.rol and pr.modulo = p_modulo
    where ou.obra_id = p_obra and ou.usuario_id = auth.uid()
      and case p_accion when 'editar' then pr.nivel = 'E' else pr.nivel in ('V','E') end
  )
$$;

-- Vista acotada: permite mostrar en una obra los nombres y roles de sus responsables
-- sin exponer correos ni el padrón global de usuarios.
create view public.contactos_obra with (security_barrier = true) as
  select ou.obra_id, ou.usuario_id, p.nombre, ou.rol
  from public.obra_usuarios ou join public.perfiles p on p.id = ou.usuario_id and p.activo
  where public.puede_en_obra(ou.obra_id, 'Ficha técnica', 'ver');

-- La aprobación se comprueba en servidor: un cliente no puede falsificar el aprobador.
create or replace function public.validar_transicion_valorizacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin boolean := public.es_administrador();
  v_supervisor boolean;
  v_next_version integer;
begin
  select exists (select 1 from public.obra_usuarios ou join public.perfiles p on p.id = ou.usuario_id and p.activo where ou.obra_id = new.obra_id and ou.usuario_id = auth.uid() and ou.rol = 'Supervisor') into v_supervisor;
  if tg_op = 'INSERT' then
    if new.estado <> 'Pendiente de revisión' or new.registrada_por <> auth.uid() then
      raise exception 'Una valorización nueva debe quedar pendiente y registrada por la sesión actual.' using errcode = '42501';
    end if;
    select coalesce(max(version) filter (where estado in ('Aprobada', 'Pagada')), 0) + 1 into v_next_version
      from public.valorizacion_versiones where valorizacion_id = new.valorizacion_id;
    if new.version <> v_next_version then raise exception 'La versión debe continuar la última versión oficial.' using errcode = '23514'; end if;
    new.registrada_en := now();
    new.aprobada_por := null;
    new.aprobada_en := null;
    new.pagada_en := null;
    return new;
  end if;
  if (new.id, new.obra_id, new.valorizacion_id, new.version)
     is distinct from (old.id, old.obra_id, old.valorizacion_id, old.version) then
    raise exception 'La identidad y el número de una versión no se pueden cambiar.' using errcode = '23514';
  end if;
  if (new.vb, new.reajuste, new.deduccion, new.adelanto_directo, new.adelanto_materiales, new.fondo_garantia, new.penalidades)
     is distinct from
     (old.vb, old.reajuste, old.deduccion, old.adelanto_directo, old.adelanto_materiales, old.fondo_garantia, old.penalidades)
     and not public.puede_en_obra(new.obra_id, 'Valorizaciones', 'editar') then
    raise exception 'No tienes permiso para editar esta valorización.' using errcode = '42501';
  end if;
  if old.estado in ('Aprobada', 'Pagada') and
     (new.vb, new.reajuste, new.deduccion, new.adelanto_directo, new.adelanto_materiales, new.fondo_garantia, new.penalidades, new.version)
     is distinct from
     (old.vb, old.reajuste, old.deduccion, old.adelanto_directo, old.adelanto_materiales, old.fondo_garantia, old.penalidades, old.version) then
    raise exception 'Una versión aprobada es inmutable; registra una nueva versión.' using errcode = '23514';
  end if;
  if new.estado = 'Aprobada' and old.estado <> 'Aprobada' then
    if not (v_admin or v_supervisor) then raise exception 'Solo Supervisor o Administrador pueden aprobar.' using errcode = '42501'; end if;
    if not v_admin and old.registrada_por = auth.uid() then raise exception 'No puedes aprobar una valorización registrada por ti.' using errcode = '42501'; end if;
    if old.estado <> 'Pendiente de revisión' then raise exception 'Solo se puede aprobar una valorización pendiente.' using errcode = '23514'; end if;
    new.aprobada_por := auth.uid();
    new.aprobada_en := now();
  elsif new.estado = 'Devuelta' and old.estado <> 'Devuelta' then
    if not (v_admin or v_supervisor) or old.estado <> 'Pendiente de revisión' then raise exception 'Solo Supervisor o Administrador pueden devolver una valorización pendiente.' using errcode = '42501'; end if;
    if not v_admin and old.registrada_por = auth.uid() then raise exception 'No puedes devolverte una valorización registrada por ti.' using errcode = '42501'; end if;
  elsif new.estado = 'Pagada' and old.estado <> 'Pagada' then
    if not (v_admin or v_supervisor) or old.estado <> 'Aprobada' then raise exception 'Solo Supervisor o Administrador pueden marcar como pagada una valorización aprobada.' using errcode = '42501'; end if;
    new.pagada_en := now();
  elsif new.estado not in ('Pendiente de revisión', 'Devuelta', 'Aprobada', 'Pagada') then
    raise exception 'Estado de valorización inválido.' using errcode = '23514';
  end if;
  if new.estado = 'Pendiente de revisión' and old.estado in ('Pendiente de revisión', 'Devuelta') then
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
  if new.estado <> 'Pagada' then new.pagada_en := old.pagada_en; end if;
  return new;
end;
$$;

create or replace function public.actualizar_punteros_valorizacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.valorizaciones
    set version_actual = (select max(v.version) from public.valorizacion_versiones v where v.valorizacion_id = new.valorizacion_id),
        version_oficial = (select max(v.version) from public.valorizacion_versiones v where v.valorizacion_id = new.valorizacion_id and v.estado in ('Aprobada', 'Pagada'))
    where id = new.valorizacion_id and obra_id = new.obra_id;
  return new;
end;
$$;

create or replace function public.validar_cabecera_valorizacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.creada_por <> auth.uid() then raise exception 'La valorización debe registrarla la sesión actual.' using errcode = '42501'; end if;
    new.creada_en := now();
    new.version_actual := 1;
    new.version_oficial := null;
    return new;
  end if;
  if (new.id, new.obra_id, new.periodo, new.creada_por, new.creada_en) is distinct from (old.id, old.obra_id, old.periodo, old.creada_por, old.creada_en) then
    raise exception 'No se puede cambiar la identidad de una valorización.' using errcode = '23514';
  end if;
  new.version_actual := coalesce((select max(v.version) from public.valorizacion_versiones v where v.valorizacion_id = new.id), 1);
  new.version_oficial := (select max(v.version) from public.valorizacion_versiones v where v.valorizacion_id = new.id and v.estado in ('Aprobada', 'Pagada'));
  return new;
end;
$$;

create or replace function public.validar_transicion_calendario() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_aprueba boolean;
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'Borrador' or new.creado_por <> auth.uid() then raise exception 'La versión nueva debe ser un borrador creado por la sesión actual.' using errcode = '42501'; end if;
    new.creado_en := now();
    new.presentado_en := null;
    new.aprobado_por := null;
    new.aprobado_en := null;
    return new;
  end if;
  if (new.id, new.obra_id, new.numero, new.creado_por, new.creado_en) is distinct from (old.id, old.obra_id, old.numero, old.creado_por, old.creado_en) then
    raise exception 'No se puede cambiar la identidad de una versión del calendario.' using errcode = '23514';
  end if;
  select public.puede_en_obra(old.obra_id, 'Aprobar calendario', 'editar') into v_aprueba;
  if old.estado = 'Aprobado' then raise exception 'Una versión aprobada es línea base inmutable. Crea una nueva versión.' using errcode = '23514'; end if;
  if new.estado = 'Presentado' and old.estado = 'Borrador' then
    new.presentado_en := now();
  elsif new.estado = 'Aprobado' and old.estado = 'Presentado' then
    if not v_aprueba then raise exception 'Solo un aprobador de calendario puede aprobar.' using errcode = '42501'; end if;
    new.aprobado_por := auth.uid();
    new.aprobado_en := now();
    insert into public.calendario_lineas_base (obra_id, version_id, plazo_vigente_dias, aprobado_por)
      select new.obra_id, new.id, o.plazo_dias + coalesce(sum(a.dias), 0), auth.uid()
      from public.obras o left join public.ampliaciones_plazo a on a.obra_id = o.id and a.estado = 'Registrada'
      where o.id = new.obra_id group by o.id;
    insert into public.calendario_avance_base (obra_id, version_id, periodo, monto)
      select obra_id, new.id, periodo, monto from public.avance_programado where obra_id = new.obra_id;
  elsif new.estado = 'Borrador' and old.estado = 'Presentado' then
    if not v_aprueba then raise exception 'Solo un aprobador de calendario puede observar.' using errcode = '42501'; end if;
    new.aprobado_por := null;
    new.aprobado_en := null;
  elsif new.estado <> old.estado then
    raise exception 'Transición de calendario no permitida.' using errcode = '23514';
  end if;
  if new.estado = old.estado then
    new.presentado_en := old.presentado_en;
    new.aprobado_por := old.aprobado_por;
    new.aprobado_en := old.aprobado_en;
  end if;
  return new;
end;
$$;

create or replace function public.validar_item_calendario_borrador() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_status text;
begin
  select estado into v_status from public.calendario_versiones where obra_id = (v_row->>'obra_id')::uuid and id = (v_row->>'version_id')::uuid;
  if v_status is distinct from 'Borrador' and not public.es_administrador() then raise exception 'El calendario presentado o aprobado está bloqueado.' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create or replace function public.validar_ampliacion_admin() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.es_administrador() then raise exception 'Solo el Administrador puede registrar o modificar ampliaciones de plazo.' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create or replace function public.validar_pago_planilla() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_maximo numeric(16,2);
  v_estado text;
  v_pagado numeric(16,2);
begin
  if tg_op <> 'INSERT' and not public.es_administrador() then raise exception 'Los pagos registrados no se pueden modificar ni eliminar.' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then return old; end if;
  select d.monto_planilla, p.estado into v_maximo, v_estado
    from public.planilla_detalles d join public.planillas p on p.id = d.planilla_id and p.obra_id = d.obra_id
    where d.id = new.planilla_detalle_id and d.planilla_id = new.planilla_id and d.obra_id = new.obra_id;
  if v_maximo is null then raise exception 'No se encontró la fila de planilla indicada.' using errcode = '23503'; end if;
  if v_estado <> 'Borrador' then raise exception 'La planilla está cerrada y no admite pagos nuevos.' using errcode = '23514'; end if;
  select coalesce(sum(monto), 0) into v_pagado from public.pagos_personal
    where planilla_detalle_id = new.planilla_detalle_id and (tg_op <> 'UPDATE' or id <> old.id);
  if v_pagado + new.monto > v_maximo then raise exception 'El total pagado supera el monto de la fila de planilla.' using errcode = '23514'; end if;
  new.registrado_por := auth.uid();
  new.registrado_en := now();
  return new;
end;
$$;

-- Permisos de esquema y tablas.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.contactos_obra to authenticated;
grant select, insert, update, delete on public.perfiles, public.obras, public.obra_usuarios,
  public.ampliaciones_plazo, public.calendario_versiones, public.calendario_items, public.calendario_meses,
  public.calendario_lineas_base, public.calendario_avance_base,
  public.avance_programado, public.valorizaciones, public.valorizacion_versiones, public.planillas,
  public.planilla_detalles, public.trabajadores, public.pagos_personal, public.cartas_fianza, public.carta_archivos,
  public.permisos_rol, public.auditoria to authenticated;
revoke insert, update, delete on public.perfiles from authenticated;
grant update (nombre, usuario, activo) on public.perfiles to authenticated;
grant usage, select on sequence public.auditoria_id_seq to authenticated;
revoke execute on function public.registrar_auditoria() from public, anon, authenticated;
revoke execute on function public.sincronizar_perfil_auth() from public, anon, authenticated;
revoke execute on function public.validar_transicion_valorizacion() from public, anon, authenticated;
revoke execute on function public.actualizar_punteros_valorizacion() from public, anon, authenticated;
revoke execute on function public.validar_cabecera_valorizacion() from public, anon, authenticated;
revoke execute on function public.validar_transicion_calendario() from public, anon, authenticated;
revoke execute on function public.validar_item_calendario_borrador() from public, anon, authenticated;
revoke execute on function public.validar_ampliacion_admin() from public, anon, authenticated;
revoke execute on function public.validar_pago_planilla() from public, anon, authenticated;
revoke execute on function public.es_administrador() from public, anon;
revoke execute on function public.puede_en_obra(uuid, text, text) from public, anon;
grant execute on function public.es_administrador() to authenticated;
grant execute on function public.puede_en_obra(uuid, text, text) to authenticated;

-- RLS: ninguna sesión anónima puede leer o modificar los datos de obra.
alter table public.perfiles enable row level security;
create policy perfiles_lectura on public.perfiles for select to authenticated using (id = auth.uid() or public.es_administrador());
create policy perfiles_admin_actualiza on public.perfiles for update to authenticated using (public.es_administrador()) with check (public.es_administrador());
create policy perfiles_admin_crea on public.perfiles for insert to authenticated with check (public.es_administrador());
create policy perfiles_admin_elimina on public.perfiles for delete to authenticated using (public.es_administrador());

alter table public.permisos_rol enable row level security;
create policy permisos_lectura on public.permisos_rol for select to authenticated using (true);
create policy permisos_admin_escribe on public.permisos_rol for all to authenticated using (public.es_administrador()) with check (public.es_administrador());

alter table public.obras enable row level security;
create policy obras_lectura on public.obras for select to authenticated using (public.puede_en_obra(id, 'Ficha técnica', 'ver'));
create policy obras_alta on public.obras for insert to authenticated with check (public.puede_en_obra(id, 'Ficha técnica', 'editar'));
create policy obras_edicion on public.obras for update to authenticated using (public.puede_en_obra(id, 'Ficha técnica', 'editar')) with check (public.puede_en_obra(id, 'Ficha técnica', 'editar'));
create policy obras_borrado_admin on public.obras for delete to authenticated using (public.es_administrador());

alter table public.obra_usuarios enable row level security;
create policy obra_usuarios_lectura on public.obra_usuarios for select to authenticated using (usuario_id = auth.uid() or public.es_administrador());
create policy obra_usuarios_admin_escribe on public.obra_usuarios for all to authenticated using (public.es_administrador()) with check (public.es_administrador());

alter table public.ampliaciones_plazo enable row level security;
create policy ampliaciones_lectura on public.ampliaciones_plazo for select to authenticated using (public.puede_en_obra(obra_id, 'Ficha técnica', 'ver'));
create policy ampliaciones_escritura on public.ampliaciones_plazo for all to authenticated using (public.es_administrador()) with check (public.es_administrador());
create trigger ampliacion_solo_admin before insert or update or delete on public.ampliaciones_plazo for each row execute function public.validar_ampliacion_admin();

alter table public.calendario_versiones enable row level security;
create policy calendario_versiones_lectura on public.calendario_versiones for select to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'ver'));
create policy calendario_versiones_escritura on public.calendario_versiones for all to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar'));
create trigger calendario_transicion before insert or update on public.calendario_versiones for each row execute function public.validar_transicion_calendario();

alter table public.calendario_items enable row level security;
create policy calendario_items_lectura on public.calendario_items for select to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'ver'));
create policy calendario_items_escritura on public.calendario_items for all to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar'));
create trigger calendario_items_borrador before insert or update or delete on public.calendario_items for each row execute function public.validar_item_calendario_borrador();

alter table public.calendario_meses enable row level security;
create policy calendario_meses_lectura on public.calendario_meses for select to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'ver'));
create policy calendario_meses_escritura on public.calendario_meses for all to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Calendario de obra', 'editar'));
create trigger calendario_meses_borrador before insert or update or delete on public.calendario_meses for each row execute function public.validar_item_calendario_borrador();

alter table public.avance_programado enable row level security;
create policy avance_lectura on public.avance_programado for select to authenticated using (public.puede_en_obra(obra_id, 'Avance físico', 'ver'));
create policy avance_escritura on public.avance_programado for all to authenticated using (public.puede_en_obra(obra_id, 'Avance físico', 'editar')) with check (public.puede_en_obra(obra_id, 'Avance físico', 'editar'));

alter table public.calendario_lineas_base enable row level security;
create policy calendario_lineas_base_lectura on public.calendario_lineas_base for select to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'ver'));
alter table public.calendario_avance_base enable row level security;
create policy calendario_avance_base_lectura on public.calendario_avance_base for select to authenticated using (public.puede_en_obra(obra_id, 'Calendario de obra', 'ver'));

alter table public.valorizaciones enable row level security;
create policy valorizaciones_lectura on public.valorizaciones for select to authenticated using (public.puede_en_obra(obra_id, 'Valorizaciones', 'ver'));
create policy valorizaciones_alta on public.valorizaciones for insert to authenticated with check (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar'));
create policy valorizaciones_edicion on public.valorizaciones for update to authenticated using (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar')) with check (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar'));
create policy valorizaciones_borrado_admin on public.valorizaciones for delete to authenticated using (public.es_administrador());
create trigger val_cabecera_guard before insert or update on public.valorizaciones for each row execute function public.validar_cabecera_valorizacion();

alter table public.valorizacion_versiones enable row level security;
create policy val_versiones_lectura on public.valorizacion_versiones for select to authenticated using (public.puede_en_obra(obra_id, 'Valorizaciones', 'ver'));
create policy val_versiones_alta on public.valorizacion_versiones for insert to authenticated with check (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar'));
create policy val_versiones_edicion on public.valorizacion_versiones for update to authenticated using (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar') or exists (select 1 from public.obra_usuarios ou join public.perfiles p on p.id = ou.usuario_id and p.activo where ou.obra_id = valorizacion_versiones.obra_id and ou.usuario_id = auth.uid() and ou.rol = 'Supervisor') or public.es_administrador()) with check (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar') or exists (select 1 from public.obra_usuarios ou join public.perfiles p on p.id = ou.usuario_id and p.activo where ou.obra_id = valorizacion_versiones.obra_id and ou.usuario_id = auth.uid() and ou.rol = 'Supervisor') or public.es_administrador());
create policy val_versiones_borrado on public.valorizacion_versiones for delete to authenticated using (public.puede_en_obra(obra_id, 'Valorizaciones', 'editar') and estado = 'Pendiente de revisión');
create trigger val_guardar_transicion before insert or update on public.valorizacion_versiones for each row execute function public.validar_transicion_valorizacion();
create trigger val_actualizar_punteros after insert or update of estado on public.valorizacion_versiones for each row execute function public.actualizar_punteros_valorizacion();

alter table public.planillas enable row level security;
create policy planillas_lectura on public.planillas for select to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'ver'));
create policy planillas_escritura on public.planillas for all to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Mano de obra', 'editar'));

alter table public.planilla_detalles enable row level security;
create policy planilla_detalles_lectura on public.planilla_detalles for select to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'ver'));
create policy planilla_detalles_escritura on public.planilla_detalles for all to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Mano de obra', 'editar'));

alter table public.trabajadores enable row level security;
create policy trabajadores_lectura on public.trabajadores for select to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'ver'));
create policy trabajadores_escritura on public.trabajadores for all to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'editar')) with check (public.puede_en_obra(obra_id, 'Mano de obra', 'editar'));

alter table public.pagos_personal enable row level security;
create policy pagos_lectura on public.pagos_personal for select to authenticated using (public.puede_en_obra(obra_id, 'Mano de obra', 'ver'));
create policy pagos_alta on public.pagos_personal for insert to authenticated with check (public.puede_en_obra(obra_id, 'Mano de obra', 'editar'));
create policy pagos_edicion_admin on public.pagos_personal for update to authenticated using (public.es_administrador()) with check (public.es_administrador());
create policy pagos_borrado_admin on public.pagos_personal for delete to authenticated using (public.es_administrador());
create trigger pago_validacion before insert or update or delete on public.pagos_personal for each row execute function public.validar_pago_planilla();

alter table public.cartas_fianza enable row level security;
create policy cartas_lectura on public.cartas_fianza for select to authenticated using (public.puede_en_obra(obra_id, 'Cartas de fianza', 'ver'));
create policy cartas_escritura on public.cartas_fianza for all to authenticated using (public.puede_en_obra(obra_id, 'Cartas de fianza', 'editar')) with check (public.puede_en_obra(obra_id, 'Cartas de fianza', 'editar'));

alter table public.carta_archivos enable row level security;
create policy carta_archivos_lectura on public.carta_archivos for select to authenticated using (public.puede_en_obra(obra_id, 'Cartas de fianza', 'ver'));
create policy carta_archivos_escritura on public.carta_archivos for all to authenticated using (public.puede_en_obra(obra_id, 'Cartas de fianza', 'editar')) with check (public.puede_en_obra(obra_id, 'Cartas de fianza', 'editar'));

alter table public.auditoria enable row level security;
create policy auditoria_lectura on public.auditoria for select to authenticated using (
  (obra_id is null and public.es_administrador()) or
  (obra_id is not null and public.puede_en_obra(obra_id, modulo, 'ver'))
);
-- No se conceden INSERT/UPDATE/DELETE a clientes; escribe únicamente el trigger SECURITY DEFINER.

-- Auditoría automática de cambios de negocio.
create trigger aud_obras after insert or update or delete on public.obras for each row execute function public.registrar_auditoria('Ficha técnica');
create trigger aud_perfiles after insert or update or delete on public.perfiles for each row execute function public.registrar_auditoria('Usuarios y roles');
create trigger aud_permisos after insert or update or delete on public.permisos_rol for each row execute function public.registrar_auditoria('Usuarios y roles');
create trigger aud_obra_usuarios after insert or update or delete on public.obra_usuarios for each row execute function public.registrar_auditoria('Usuarios y roles');
create trigger aud_ampliaciones after insert or update or delete on public.ampliaciones_plazo for each row execute function public.registrar_auditoria('Ficha técnica');
create trigger aud_cal_versiones after insert or update or delete on public.calendario_versiones for each row execute function public.registrar_auditoria('Calendario de obra');
create trigger aud_cal_items after insert or update or delete on public.calendario_items for each row execute function public.registrar_auditoria('Calendario de obra');
create trigger aud_cal_meses after insert or update or delete on public.calendario_meses for each row execute function public.registrar_auditoria('Calendario de obra');
create trigger aud_avance after insert or update or delete on public.avance_programado for each row execute function public.registrar_auditoria('Avance físico');
create trigger aud_val after insert or update or delete on public.valorizaciones for each row execute function public.registrar_auditoria('Valorizaciones');
create trigger aud_val_versiones after insert or update or delete on public.valorizacion_versiones for each row execute function public.registrar_auditoria('Valorizaciones');
create trigger aud_planillas after insert or update or delete on public.planillas for each row execute function public.registrar_auditoria('Mano de obra');
create trigger aud_planilla_detalles after insert or update or delete on public.planilla_detalles for each row execute function public.registrar_auditoria('Mano de obra');
create trigger aud_trabajadores after insert or update or delete on public.trabajadores for each row execute function public.registrar_auditoria('Mano de obra');
create trigger aud_pagos after insert or update or delete on public.pagos_personal for each row execute function public.registrar_auditoria('Mano de obra');
create trigger aud_cartas after insert or update or delete on public.cartas_fianza for each row execute function public.registrar_auditoria('Cartas de fianza');
create trigger aud_carta_archivos after insert or update or delete on public.carta_archivos for each row execute function public.registrar_auditoria('Cartas de fianza');

-- Archivos privados de cartas. La ruta debe iniciar con el UUID de la obra.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cartas-fianza', 'cartas-fianza', false, 20971520, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = excluded.allowed_mime_types;
create policy carta_storage_lectura on storage.objects for select to authenticated using (
  bucket_id = 'cartas-fianza' and exists (
    select 1 from public.carta_archivos ca where ca.ruta_storage = name and public.puede_en_obra(ca.obra_id, 'Cartas de fianza', 'ver')
  )
);
create policy carta_storage_carga on storage.objects for insert to authenticated with check (
  bucket_id = 'cartas-fianza' and exists (
    select 1 from public.carta_archivos ca where ca.ruta_storage = name and public.puede_en_obra(ca.obra_id, 'Cartas de fianza', 'editar')
  )
);
create policy carta_storage_borrado on storage.objects for delete to authenticated using (
  bucket_id = 'cartas-fianza' and exists (
    select 1 from public.carta_archivos ca where ca.ruta_storage = name and public.puede_en_obra(ca.obra_id, 'Cartas de fianza', 'editar')
  )
);

commit;
