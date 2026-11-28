# Gestión de obras Atlanta

Aplicación de gestión de obras organizada como un proyecto con frontend y base de datos versionada.

## Carpetas

```text
.
├── frontend/    Aplicación Angular: presentación, modelos, DAO y dependencias npm
├── supabase/    Esquema PostgreSQL, migraciones SQL y funciones seguras de servidor
└── .vscode/     Configuración del espacio de trabajo
```

## Ejecutar el frontend

```powershell
npm start
```

Ejecuta `npm start` desde la raíz del repositorio. El lanzador usa las dependencias instaladas en `frontend/`. Si es la primera instalación, ejecuta `npm install --prefix frontend` una vez.

## Base de datos

El frontend usa Supabase Auth, PostgreSQL con RLS y Storage privado a través de adaptadores DAO. La guía de configuración y despliegue está en [`supabase/README.md`](supabase/README.md).

## Publicar en Vercel

Configura la raíz del proyecto en Vercel como la raíz de este repositorio. El archivo `vercel.json` instala las dependencias del frontend, ejecuta la compilación de producción y publica `frontend/dist/gestion-obras/browser`. También redirige las rutas de Angular a `index.html`. La aplicación conserva la conexión al proyecto Supabase configurado en el frontend.

El acceso usa Google OAuth de Supabase para Administrador, Residente y Supervisor. Usuarios Solo lectura también pueden usar correo y una contraseña individual asignada al autorizar la cuenta. Configura las credenciales OAuth de Google y agrega el origen local actual y `https://<dominio-vercel>/login` a las URLs permitidas de Supabase Auth. La configuración y la lista de correos permitidos se describen en [`supabase/README.md`](supabase/README.md).

## Estructura MVC actual

- `frontend/src/app/pages/`: pantallas y controladores de presentación Angular.
- `frontend/src/app/core/modelos/`: modelos y reglas de negocio.
- `frontend/src/app/core/dao/`: contratos DAO.
- `frontend/src/app/core/persistencia/supabase/`: adaptadores activos de Supabase.
- `frontend/src/app/core/persistencia/local/`: adaptadores locales conservados para desarrollo y pruebas; no están seleccionados en la aplicación.
- `frontend/src/app/core/estado/`: señal compartida de actualización de interfaz.
- `supabase/migrations/`: cambios versionados del esquema de base de datos.
