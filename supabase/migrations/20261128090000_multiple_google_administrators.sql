-- Permite varios administradores y guarda el rol de cada cuenta autorizada por Google.
begin;

drop index if exists public.perfiles_un_solo_administrador;

alter table public.google_accesos
  add column if not exists es_administrador boolean not null default false;

create or replace function public.sincronizar_perfil_auth() returns trigger
language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare
  v_email text;
  v_nombre text;
  v_usuario text;
  v_es_administrador boolean := false;
begin
  v_email := lower(coalesce(new.email, ''));
  v_nombre := coalesce(new.raw_user_meta_data->>'nombre', new.raw_user_meta_data->>'full_name', split_part(v_email, '@', 1));
  v_usuario := lower(trim(coalesce(new.raw_user_meta_data->>'usuario', split_part(v_email, '@', 1) || '_' || left(new.id::text, 6))));

  select ga.es_administrador into v_es_administrador
  from public.google_accesos ga
  where ga.correo = v_email;
  v_es_administrador := coalesce(v_es_administrador, false);

  insert into public.perfiles (id, nombre, usuario, correo, activo, es_administrador)
  values (new.id, left(v_nombre, 120), left(v_usuario, 40), v_email, v_es_administrador, v_es_administrador)
  on conflict (id) do update set correo = excluded.correo, actualizado_en = now();
  return new;
end;
$$;

commit;
