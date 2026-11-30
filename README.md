# Sistema de gestión de obras y valorizaciones — Constructora Atlanta E.I.R.L.

Aplicación web desarrollada para gestionar la información de obras de construcción, el seguimiento de su avance y el control de valorizaciones. El sistema centraliza información operativa y permite administrar el acceso según los roles y permisos de cada usuario.

## Tecnologías

- **Frontend:** Angular 22.
- **Base de datos:** PostgreSQL.
- **Backend y servicios:** Supabase.
- **Autenticación:** Supabase Auth y Google OAuth.
- **Almacenamiento:** Supabase Storage con bucket privado.
- **Despliegue:** Vercel.
- **Control de versiones:** Git y GitHub.

## Estructura del proyecto

```text
.
├── frontend/    Aplicación Angular: presentación, modelos, DAO y dependencias npm
├── supabase/    Esquema PostgreSQL, migraciones SQL y funciones seguras de servidor
└── .vscode/     Configuración del espacio de trabajo
```

## Funcionalidades principales

El sistema está organizado en los siguientes módulos:

- **Ficha técnica:** información general de las obras.
- **Valorizaciones:** gestión de valorizaciones y sus versiones.
- **Avance físico:** seguimiento del avance de ejecución.
- **Calendario de obra:** planificación y seguimiento de actividades.
- **Aprobar calendario:** revisión y aprobación de la planificación.
- **Mano de obra:** administración de trabajadores y registros relacionados.
- **Cartas de fianza:** gestión de cartas y sus documentos adjuntos.
- **Usuarios y roles:** administración de usuarios, asignaciones y permisos.

### Roles de usuario

El sistema contempla cuatro roles:

- **Administrador:** administración general del sistema y de los accesos.
- **Residente:** acceso a las funciones autorizadas para su obra.
- **Supervisor:** revisión y aprobación de operaciones según sus permisos.
- **Solo lectura:** consulta de información sin permisos de modificación.

Los permisos se aplican tanto en la interfaz como en la base de datos.

## Arquitectura y organización

El frontend sigue una organización basada en el patrón DAO (Data Access Object), separando las reglas de negocio de los mecanismos de persistencia.

- `frontend/src/app/pages/`: pantallas y componentes de presentación Angular.
- `frontend/src/app/core/modelos/`: modelos y reglas de negocio.
- `frontend/src/app/core/dao/`: contratos DAO.
- `frontend/src/app/core/persistencia/supabase/`: adaptadores activos de Supabase.
- `frontend/src/app/core/persistencia/local/`: adaptadores locales conservados para desarrollo y pruebas; no están seleccionados en la aplicación.
- `frontend/src/app/core/estado/`: señal compartida para actualizar la interfaz.
- `supabase/migrations/`: cambios versionados del esquema de base de datos.

## Seguridad

La aplicación utiliza mecanismos de seguridad de Supabase:

- Autenticación mediante Google OAuth.
- Acceso con correo y contraseña individual para usuarios Solo lectura.
- Row Level Security (RLS) en las tablas correspondientes.
- Políticas de autorización mediante roles, permisos y asignaciones a obras.
- Funciones de servidor para operaciones administrativas protegidas.
- Almacenamiento privado para documentos de cartas de fianza.

Las operaciones se validan en el servidor y en la base de datos, evitando depender únicamente de las restricciones visuales del frontend.

## Ejecutar el frontend

Ejecuta los siguientes comandos desde la raíz del repositorio.

Primera instalación:

```bash
npm install --prefix frontend
```

Iniciar el entorno de desarrollo:

```bash
npm start
```

Compilar para producción:

```bash
npm run build
```

Ejecutar las pruebas:

```bash
npm test
```

La configuración de conexión con Supabase se encuentra en el frontend. Para configurar las credenciales y los servicios del proyecto, consulta [`supabase/README.md`](supabase/README.md).

## Pruebas y validación

Durante la validación del proyecto se realizaron pruebas automatizadas y comprobaciones de seguridad y funcionamiento.

- **Pruebas automatizadas:** 38 de 38 pruebas aprobadas.
- **Compilación:** compilación de producción completada correctamente.
- **Autorización:** comprobaciones de acceso según roles y permisos.
- **RLS:** validación de restricciones de acceso y operaciones no autorizadas.
- **Autenticación:** comprobación de los métodos de acceso implementados.

Los resultados corresponden a las pruebas ejecutadas durante la etapa de validación del proyecto.

## Despliegue

La aplicación se encuentra desplegada en Vercel:

**[Abrir Gestión de Obras Atlanta](https://gestion-obras-atlanta-frontend.vercel.app)**

Para configurar el despliegue:

1. Conectar el repositorio de GitHub con Vercel.
2. Configurar la raíz del proyecto como la raíz del repositorio.
3. Utilizar la configuración de compilación definida en `vercel.json`.
4. Configurar las URLs permitidas y las credenciales de autenticación en Supabase.

El archivo `vercel.json` instala las dependencias del frontend, ejecuta la compilación de producción y publica `frontend/dist/gestion-obras/browser`. También permite resolver las rutas de Angular mediante `index.html`.

## Monitoreo

La revisión del funcionamiento del sistema se realizó mediante los registros y herramientas disponibles en los servicios utilizados:

- **Vercel:** revisión de registros de ejecución y despliegue.
- **Supabase:** revisión de registros de PostgreSQL, Auth y Edge Functions.

Esta etapa permitió inspeccionar eventos de funcionamiento y autenticación. La incorporación de alertas automáticas y herramientas especializadas de métricas y rendimiento queda como una mejora futura.

## Mantenimiento y respaldos

Se desarrolló un script de PowerShell para generar respaldos de la base de datos PostgreSQL en formato personalizado.

El procedimiento contempla:

- Generación del respaldo mediante `pg_dump`.
- Cálculo de la huella SHA-256 para verificar su integridad.
- Registro de resultados en un archivo de log.
- Programación de una tarea de respaldo mediante el Programador de tareas de Windows.
- Validación de lectura del archivo y una prueba parcial de restauración en una instancia local.

**Alcance del respaldo:** el procedimiento implementado respalda el esquema `public`. No constituye un respaldo integral de todos los componentes internos de Supabase, como Auth y Storage. La prueba de restauración local fue parcial y no demuestra una recuperación completa del proyecto.

La programación automática fue configurada y probada durante la validación; actualmente se encuentra deshabilitada.

## Configuración de autenticación

El acceso utiliza Google OAuth de Supabase para Administradores, Residentes y Supervisores. Los usuarios Solo lectura pueden ingresar mediante correo electrónico y una contraseña individual asignada durante la autorización de su cuenta.

Para habilitar la autenticación, configura las credenciales OAuth de Google y agrega los orígenes correspondientes a las URLs permitidas de Supabase Auth, incluyendo la dirección local de desarrollo y la URL de producción.

Consulta [`supabase/README.md`](supabase/README.md) para conocer los procedimientos de configuración, migraciones y despliegue de los servicios.

## Repositorio

Código fuente: [cbnlls/gestion-obras-atlanta](https://github.com/cbnlls/gestion-obras-atlanta)
