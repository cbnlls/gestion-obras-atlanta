-- Lista de correos autorizados para el acceso de Google OAuth.
-- Los usuarios existentes se conservan y quedan autorizados por su correo actual.
begin;

create table public.google_accesos (
  correo text primary key check (correo = lower(trim(correo))),
  autorizado_por uuid references public.perfiles(id) on delete set null,
  creado_en timestamptz not null default now()
);

insert into public.google_accesos (correo, autorizado_por)
select correo, (select id from public.perfiles where es_administrador limit 1)
from public.perfiles
on conflict (correo) do nothing;

alter table public.google_accesos enable row level security;
revoke all on public.google_accesos from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant select on public.google_accesos to supabase_auth_admin;

create or replace function public.validar_google_autorizado(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_correo text := lower(trim(coalesce(event->'user'->>'email', '')));
  v_proveedor text := coalesce(event->'user'->'app_metadata'->>'provider', '');
begin
  if v_proveedor not in ('google', 'email') then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Este sistema solo permite acceso mediante una cuenta Google autorizada.'
    ));
  end if;

  if v_correo = '' or not exists (select 1 from public.google_accesos where correo = v_correo) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Este correo no está autorizado. Contacta al administrador del sistema.'
    ));
  end if;

  return '{}'::jsonb;
end;
$$;

grant execute on function public.validar_google_autorizado(jsonb) to supabase_auth_admin;
revoke execute on function public.validar_google_autorizado(jsonb) from public, anon, authenticated;

commit;
