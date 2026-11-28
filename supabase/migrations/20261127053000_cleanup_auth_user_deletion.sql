-- Remove account access links when an Auth user is deleted. Memberships are
-- account-scoped; project records authored by a user remain protected by their
-- existing foreign keys and must not be silently discarded.
begin;

alter table public.obra_usuarios
  drop constraint if exists obra_usuarios_usuario_id_fkey;

alter table public.obra_usuarios
  add constraint obra_usuarios_usuario_id_fkey
  foreign key (usuario_id)
  references public.perfiles(id)
  on delete cascade;

create or replace function public.limpiar_acceso_google_al_borrar_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.email is not null then
    delete from public.google_accesos
    where correo = lower(trim(old.email));
  end if;
  return old;
end;
$$;

revoke execute on function public.limpiar_acceso_google_al_borrar_auth_user()
  from public, anon, authenticated;

drop trigger if exists limpiar_google_acceso_al_borrar_auth_user on auth.users;
create trigger limpiar_google_acceso_al_borrar_auth_user
  before delete on auth.users
  for each row execute function public.limpiar_acceso_google_al_borrar_auth_user();

commit;
