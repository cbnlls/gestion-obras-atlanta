# Base de datos · Gestión de obras

Este directorio es la fuente versionada del esquema Supabase. El proyecto remoto es **Gestion de Obras Atlanta** (`cbkcfrcwjhgruepzmrel`). La estructura SQL ya se ejecutó desde SQL Editor; aquí la estamos incorporando al control ordenado de migraciones para que los siguientes cambios no se vuelvan a ejecutar manualmente.

## Estructura

```text
supabase/
├── .gitignore
├── config.toml
├── functions/
│   └── invitar-usuario/index.ts
├── README.md
└── migrations/
    └── 20261126210000_initial_schema.sql
```

- `config.toml`: configuración local de Supabase CLI; no contiene claves ni contraseñas.
- `migrations/`: cambios SQL inmutables, ordenados por marca de tiempo. Cada cambio futuro debe agregarse como un archivo nuevo.
- `functions/`: operaciones privilegiadas ejecutadas en el servidor; nunca contienen secretos dentro del código.
- `README.md`: modelo de datos y procedimientos de sincronización.

## Conexión de la aplicación

El frontend ya selecciona los DAO de Supabase en `frontend/src/app/app.config.ts`. Auth valida el perfil, los permisos por rol vienen de `permisos_rol`, los módulos escriben en sus tablas correspondientes y los adjuntos usan el bucket privado `cartas-fianza`. Los tipos del cliente están generados desde el esquema remoto en `frontend/src/app/core/persistencia/supabase/database.types.ts`; actualízalos después de aplicar cambios de esquema. Las claves públicas del cliente están en `frontend/src/app/core/persistencia/supabase/configuracion.ts`; no coloques ahí una `service_role key`.

Los datos que queden en el `localStorage` de instalaciones anteriores no se importan automáticamente. La aplicación activa ya no los usa para obras, valorizaciones, planillas, pagos, cartas ni permisos. Antes de usarla con información real, revisa en Supabase que RLS esté habilitado y que las cuentas tengan sus obras asignadas.

El alta de acceso usa la función de servidor `invitar-usuario`; la clave administrativa queda en el entorno de Supabase y nunca viaja al navegador. La función registra el correo autorizado, prepara una cuenta sin enviar correo y asigna roles/obras. Despliégala desde la raíz del proyecto después de iniciar sesión en Supabase CLI:

```powershell
supabase functions deploy invitar-usuario --project-ref cbkcfrcwjhgruepzmrel
```

La aplicación usa el proveedor Google OAuth incluido en `@supabase/supabase-js`; no requiere una librería adicional ni SMTP para iniciar sesión. En Google Cloud crea un cliente OAuth web, configura como URI de redirección autorizada `https://cbkcfrcwjhgruepzmrel.supabase.co/auth/v1/callback` y copia el ID/Secreto en **Authentication → Sign In / Providers → Google** de Supabase. No guardes el secreto en el frontend.

Antes de habilitar Google, aplica la migración que crea y carga `google_accesos`, y configura en **Authentication → Hooks → Before User Created** la función Postgres `public.validar_google_autorizado`. El hook bloquea correos que no estén en la lista. Las cuentas existentes se agregan durante la migración; los nuevos accesos se agregan desde **Usuarios y roles → Autorizar acceso**.

En **Authentication → URL Configuration**, agrega `http://localhost:4200/login` y `https://<dominio-vercel>/login` a **Redirect URLs**. Configura además **Site URL** con el dominio de producción. No uses comodines amplios en las URLs de redirección.

Una autorización crea la cuenta en Supabase Auth, registra el rol en las obras elegidas y deja el perfil inactivo si así se indicó. Usuarios de Residente y Supervisor usan Google con el correo autorizado. Para Solo lectura se define una contraseña individual en el formulario; pueden existir varios y ninguno recibe correo. Todas las cuentas deben tener el acceso activado.

### Acceso con Google

La pantalla ofrece Google OAuth para Administrador, Residente y Supervisor, y correo/contraseña para cuentas asignadas exclusivamente como Solo lectura. Supabase vincula automáticamente una identidad OAuth verificada con una cuenta existente que tenga el mismo correo; así se conserva el UUID del perfil y sus asignaciones. El cliente y las funciones RLS validan el método de sesión, el perfil activo y los roles asignados.

Si un usuario no autorizado inicia un flujo OAuth, el hook `validar_google_autorizado` rechaza la creación en Auth. Mantén activo el hook. El proveedor Email debe seguir habilitado para el inicio de sesión Solo lectura; la app no invoca envío de correo. La migración `20261127043000_readonly_password_auth.sql` aplica en RLS que las sesiones de contraseña solo puedan leer y solo si todas las asignaciones del usuario son Solo lectura. Google sigue siendo obligatorio para Administrador, Residente y Supervisor.

La migración `20261128090000_multiple_google_administrators.sql` permite varios administradores. Marca `google_accesos.es_administrador` para las cuentas autorizadas que deban recibir ese rol. Cada persona debe iniciar sesión con Google una vez para que Auth cree su usuario y el trigger genere su perfil activo. No se envían invitaciones ni correos.

## Modelo incluido

| Tablas | Uso |
|---|---|
| `perfiles`, `permisos_rol`, `obra_usuarios` | Perfiles ligados a Supabase Auth, matriz de permisos y asignaciones por obra. Los administradores activos tienen acceso global. |
| `obras`, `ampliaciones_plazo` | Datos contractuales, responsables por asignación e historial de ampliaciones. |
| `calendario_versiones`, `calendario_items`, `calendario_meses`, `calendario_lineas_base`, `calendario_avance_base` | Calendario valorizado versionado, meses programados y fotografía de la línea base aprobada. |
| `avance_programado` | Avance mensual, independiente del calendario valorizado. |
| `valorizaciones`, `valorizacion_versiones` | Valorizaciones por período con revisión, aprobación y pago. La base valida quién puede aprobar y evita la autoaprobación del Supervisor. |
| `trabajadores`, `planillas`, `planilla_detalles`, `pagos_personal` | Llenado de planilla por mes y pagos, incluyendo pagos parciales. **No almacena asistencia diaria.** |
| `cartas_fianza`, `carta_archivos` | Cartas y metadatos de archivos; los binarios se almacenan en el bucket privado `cartas-fianza`. |
| `auditoria` | Cambios de negocio con actor, módulo, fecha y valores anteriores/nuevos. |

La migración habilita RLS, crea las políticas de datos y del bucket, y precarga 24 permisos iniciales. Los períodos se guardan con fecha del primer día del mes; los montos usan `numeric` y las claves son UUID.

## Sincronizar la base que ya existe

La estructura inicial ya está creada en el proyecto remoto. En la revisión del 27-11-2026, las 20 tablas y los nombres de sus columnas coincidieron con los tipos remotos; las 20 tienen RLS habilitado y también están las 50 políticas, 26 triggers y 11 funciones declaradas aquí. Se registró `20261126210000` como aplicada usando `migration repair`; este comando solo actualizó el historial y no ejecutó SQL. La comparación completa de definiciones con `db diff --remote` no pudo ejecutarse porque el equipo no tiene Docker ni Podman. Antes de crear/aplicar cambios futuros, instala Docker o Podman para comparar también las definiciones de restricciones, funciones y políticas.

Instala [Supabase CLI](https://supabase.com/docs/guides/cli), abre PowerShell en la carpeta raíz del proyecto y ejecuta:

```powershell
supabase login
supabase link --project-ref cbkcfrcwjhgruepzmrel
supabase migration list --remote
```

`supabase link` puede pedir la contraseña de la base de datos; escríbela en la consola cuando CLI la solicite. No la guardes en este repositorio.

Antes de registrar la migración como aplicada, compara el archivo local con la instancia:

```powershell
supabase db diff --remote
```

Si el diff no muestra cambios, registra el timestamp como aplicado **sin volver a ejecutar el SQL**:

```powershell
supabase migration repair 20261126210000 --status applied --remote
supabase migration list --remote
```

Si el diff muestra cambios, detente y concilia la diferencia en el archivo antes de reparar el historial. No ejecutes `supabase db push` mientras `20261126210000` figure como pendiente: intentaría crear de nuevo las tablas que ya existen. Supabase separa los archivos locales de la tabla remota `supabase_migrations.schema_migrations`; `migration repair` corrige solo ese registro, no aplica SQL. [Guía oficial de migraciones](https://supabase.com/docs/guides/deployment/database-migrations), [referencia de `migration repair`](https://supabase.com/docs/reference/cli/supabase-migration-repair).

## Flujo normal a partir de ahora

1. Crear una migración nueva: `supabase migration new nombre_del_cambio`.
2. Escribir el `ALTER`, nueva tabla, índice o política en el archivo creado.
3. Revisar la propuesta con `supabase db push --dry-run --remote`.
4. Aplicarla con `supabase db push --remote`.
5. Confirmar que figura como aplicada: `supabase migration list --remote`.

No edites una migración que ya se aplicó; crea otra que modifique el esquema. No guardes secretos en `config.toml`, SQL versionado ni archivos Angular.

## Administrador inicial

Para activar el perfil de la cuenta administradora inicial, usa el correo de esa cuenta en SQL Editor:

```sql
update public.perfiles
set activo = true, es_administrador = true, actualizado_en = now()
where lower(correo) = 'admin@empresa.com';
```

Confirma que el resultado sea `UPDATE 1`. La migración de Google agrega el correo de los perfiles existentes a `google_accesos`. Las demás cuentas se autorizan desde **Usuarios y roles**. La `service_role key` nunca debe exponerse en Angular.

## Importación de datos antiguos

La conexión no convierte registros numéricos de `localStorage` a UUID ni importa archivos de IndexedDB. Si hay información que se deba conservar, respáldala antes y planifica una importación validada por separado; no copies datos del navegador directamente a producción.
