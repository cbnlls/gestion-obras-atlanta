# Informe de cierre técnico
## Gestión de Obras Atlanta — Versión 1.0

**Fecha:** 29 de noviembre de 2026  
**Estado:** Primera versión desplegada en producción

## 1. Descripción del proyecto

Aplicación web para la gestión y seguimiento de obras, desarrollada con Angular y Supabase. Permite administrar información técnica, valorizaciones, avances físicos, calendarios, mano de obra, cartas de fianza y usuarios con distintos niveles de acceso.

## 2. Tecnologías utilizadas

| Tecnología | Uso |
|---|---|
| Angular 22.2.0 | Aplicación frontend |
| TypeScript | Lenguaje de desarrollo |
| Supabase | Backend, base de datos y autenticación |
| PostgreSQL | Base de datos relacional |
| Supabase Auth | Autenticación de usuarios |
| Supabase Storage | Almacenamiento de documentos |
| Edge Functions | Operaciones administrativas del servidor |
| Vercel | Despliegue del frontend |
| GitHub | Control de versiones |

## 3. Despliegue en producción

- **Repositorio:** `cbnlls/gestion-obras-atlanta`
- **URL de producción:** https://gestion-obras-atlanta-frontend.vercel.app
- **Plataforma:** Vercel
- **Estado del último despliegue revisado:** `Ready`
- **Commit desplegado:** `297adcb`
- **Rama:** `main`

El despliegue se realizó correctamente desde GitHub mediante la integración con Vercel.

## 4. Pruebas realizadas

- 38 pruebas automatizadas aprobadas.
- Compilación de producción completada.
- Inicio de sesión con Google.
- Inicio de sesión con correo y contraseña.
- Persistencia de sesión y navegación.
- Verificación funcional de los módulos en producción.
- Pruebas de acceso del rol Solo lectura.
- Verificación de restricciones de modificación para Solo lectura.
- Pruebas iniciales de seguridad mediante RLS.
- Prueba de autenticación de la Edge Function `invitar-usuario`.

**Alcance:** la validación funcional general no equivale a probar exhaustivamente todas las operaciones de escritura, aprobación y transición de estados para cada rol.

## 5. Seguridad implementada y revisada

- Políticas Row Level Security (RLS).
- Control de acceso por roles.
- Verificación de administradores en operaciones privilegiadas.
- Restricciones de acceso a documentos.
- Auditoría de operaciones.
- Validaciones en la Edge Function `invitar-usuario`.
- Uso de la clave `service_role` exclusivamente en el servidor.

Para el rol **Solo lectura**, se mantiene el comportamiento acordado: puede visualizar la existencia de documentos adjuntos de cartas de fianza, pero no abrirlos ni descargar su contenido.

No se realizó una prueba de penetración externa ni una auditoría independiente integral.

## 6. Monitoreo inicial

Se revisaron los registros disponibles en Supabase y Vercel:

- **PostgreSQL:** sin errores visibles en los registros examinados; se observaron mensajes normales de checkpoint y consultas del Dashboard.
- **Auth:** se observaron inicios de sesión correctos, un error `400` por credenciales inválidas y un error `500` aislado con el mensaje `context canceled`. No se observó una recurrencia en los registros compartidos.
- **Edge Functions:** se revisó el código de `invitar-usuario`; la vista consultada no mostraba registros de ejecución.
- **Vercel:** el último despliegue revisado figuraba como `Ready`. No había Runtime Logs recientes, algo compatible con un frontend estático.

Esta revisión es una comprobación inicial de los registros disponibles, no un monitoreo continuo ni una garantía de ausencia de errores.

## 7. Pendientes y mejoras futuras

1. Restringir el origen CORS de la Edge Function al dominio autorizado, evaluando también los orígenes locales de desarrollo.
2. Implementar correos automáticos de invitación cuando estén disponibles los permisos para administrar secretos de Edge Functions.
3. Completar pruebas específicas de los roles Residente y Supervisor.
4. Ampliar las pruebas de operaciones de escritura y aprobación en producción.
5. Revisar periódicamente los registros de Supabase.
6. Evaluar las advertencias de dependencias y módulos CommonJS identificadas durante la compilación.
7. Considerar una auditoría de seguridad externa antes de un uso de mayor criticidad.

## 8. Estado final

La primera versión de Gestión de Obras Atlanta se encuentra desplegada y operativa en producción. Se considera concluida la etapa inicial de desarrollo, pruebas, seguridad, despliegue y revisión de monitoreo.

El proyecto pasa a una etapa de mantenimiento, seguimiento y futuras mejoras. Los pendientes indicados no deben interpretarse como funcionalidades ya implementadas.

**Versión documentada:** 1.0  
**Fecha de cierre:** 29/11/2026
