# Frontend · Gestión de obras Atlanta

Aplicación web construida con Angular 22.

## Ejecutar

Desde esta carpeta:

```powershell
npm install
npm start
```

Para ejecutar comandos de Supabase CLI, vuelve a la carpeta raíz del proyecto; ahí está `supabase/config.toml`.

## Organización MVC y acceso a datos

```text
src/app/
├── pages/             Presentación: pantallas y controladores Angular
├── modales/           Formularios y flujos de interacción
├── core/
│   ├── modelos/       Reglas de negocio y modelos de dominio
│   ├── dao/           Contratos DAO (puertos de persistencia)
│   ├── persistencia/
│   │   ├── supabase/  Implementaciones activas con Supabase Auth, PostgreSQL y Storage
│   │   └── local/     Adaptadores locales conservados para desarrollo y pruebas
│   ├── estado/        Señales compartidas de actualización de la interfaz
│   ├── guards.ts      Protección de rutas por sesión y permisos
│   ├── export/        Generación e importación de Excel
│   └── utils/         Funciones compartidas
├── layout/            Estructura general de navegación
└── shared/            Componentes reutilizables
```

Flujo de acceso a datos:

```text
pages/controladores → modelos → contratos DAO → adaptador de persistencia → datos
```

Los componentes de página no llaman directamente a Supabase ni contienen consultas de persistencia. `core/dao/` contiene contratos; `core/persistencia/supabase/` mantiene las implementaciones activas seleccionadas desde `app.config.ts`.

La base usa UUID y el modelo actual conserva identificadores numéricos heredados. Antes de cambiar el proveedor local por Supabase, hay que adaptar los identificadores y hacer asíncronas las operaciones del DAO que hoy son síncronas.

## Estado de la conexión Supabase

- `core/persistencia/supabase/` contiene la configuración pública, el cliente único y el adaptador DAO de autenticación.
- `app.config.ts` registra Supabase Auth y restaura una sesión válida antes de iniciar Angular.
- El login usa Google OAuth para Administrador, Residente y Supervisor; Solo lectura también puede ingresar con su contraseña individual. Supabase valida método de acceso, correo autorizado, perfil activo y rol.
- El acceso usa Google OAuth. El backend permite solo correos incluidos en `google_accesos`; además comprueba que el perfil esté activo y tenga su rol asignado.
- Obras, valorizaciones, personal, calendario, cartas, usuarios y permisos se cargan desde Supabase. Los archivos de cartas se guardan en Storage privado.

Para habilitar el administrador inicial, usa la cuenta de Supabase Auth ligada al correo Google, activa el perfil y asígnale `es_administrador` siguiendo la sección **Administrador inicial** de `../supabase/README.md`. La migración de acceso autoriza los correos de perfiles existentes; los nuevos usuarios se registran desde **Usuarios y roles**.

## Base de datos

El esquema PostgreSQL, la configuración de Supabase CLI y las migraciones están en [`../supabase/README.md`](../supabase/README.md).
