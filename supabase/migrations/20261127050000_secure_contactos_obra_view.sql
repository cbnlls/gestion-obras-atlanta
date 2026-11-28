-- Run the contacts view with the caller's permissions so underlying RLS applies.
begin;

alter view public.contactos_obra
  set (security_invoker = true, security_barrier = true);

-- The view only needs membership metadata for works the caller may read.
-- Keep this permission narrow to the Ficha técnica module.
drop policy if exists obra_usuarios_lectura_contactos on public.obra_usuarios;
create policy obra_usuarios_lectura_contactos
  on public.obra_usuarios
  for select
  to authenticated
  using (
    usuario_id = auth.uid()
    or public.es_administrador()
    or public.puede_en_obra(obra_id, 'Ficha técnica', 'ver')
  );

commit;
