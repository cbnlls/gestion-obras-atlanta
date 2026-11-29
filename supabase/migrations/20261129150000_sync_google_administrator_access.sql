-- Sincroniza los administradores existentes con la lista de accesos Google.
begin;

update public.google_accesos ga
set es_administrador = true
from public.perfiles p
where ga.correo = lower(p.correo)
  and p.activo = true
  and p.es_administrador = true
  and ga.es_administrador = false;

commit;
