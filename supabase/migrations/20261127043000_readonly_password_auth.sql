-- Allow email/password authentication only for accounts whose assignments are
-- exclusively Solo lectura. Google remains required for every other role.
begin;

create or replace function public.sesion_google_autorizada() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select
    coalesce(auth.jwt()->'amr', '[]'::jsonb) @> '[{"method":"oauth"}]'::jsonb
    and coalesce(auth.jwt()->'app_metadata'->'providers', '[]'::jsonb) ? 'google'
    and exists (
      select 1 from public.google_accesos ga
      where ga.correo = lower(coalesce(auth.jwt()->>'email', ''))
    )
$$;

create or replace function public.sesion_solo_lectura() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select
    coalesce(auth.jwt()->'amr', '[]'::jsonb) @> '[{"method":"password"}]'::jsonb
    and exists (select 1 from public.obra_usuarios ou where ou.usuario_id = auth.uid())
    and not exists (
      select 1 from public.obra_usuarios ou
      where ou.usuario_id = auth.uid() and ou.rol <> 'Solo lectura'
    )
$$;

create or replace function public.es_administrador() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.sesion_google_autorizada()
    and exists (select 1 from public.perfiles p where p.id = auth.uid() and p.activo and p.es_administrador)
$$;

create or replace function public.puede_en_obra(p_obra uuid, p_modulo text, p_accion text default 'ver') returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when public.sesion_google_autorizada() then
      public.es_administrador() or exists (
        select 1 from public.obra_usuarios ou
        join public.perfiles p on p.id = ou.usuario_id and p.activo
        join public.permisos_rol pr on pr.rol = ou.rol and pr.modulo = p_modulo
        where ou.obra_id = p_obra and ou.usuario_id = auth.uid()
          and case p_accion when 'editar' then pr.nivel = 'E' else pr.nivel in ('V','E') end
      )
    when public.sesion_solo_lectura() and p_accion = 'ver' then exists (
      select 1 from public.obra_usuarios ou
      join public.perfiles p on p.id = ou.usuario_id and p.activo
      join public.permisos_rol pr on pr.rol = ou.rol and pr.modulo = p_modulo
      where ou.obra_id = p_obra and ou.usuario_id = auth.uid()
        and ou.rol = 'Solo lectura' and pr.nivel in ('V','E')
    )
    else false
  end
$$;

revoke execute on function public.sesion_google_autorizada() from public, anon;
revoke execute on function public.sesion_solo_lectura() from public, anon;
grant execute on function public.sesion_google_autorizada() to authenticated;
grant execute on function public.sesion_solo_lectura() to authenticated;
grant execute on function public.es_administrador() to authenticated;
grant execute on function public.puede_en_obra(uuid, text, text) to authenticated;

commit;
