# Transición propuesta a subroles explícitos

## Situación actual

El subrol reside en `Church.representativeRoles`. Cuando un representante pertenece a `Church.representatives` pero no tiene una fila de subrol, `church-permissions.js` le concede temporalmente permisos de administrador. La consulta de alcance repite esa compatibilidad. El cambio directo de `User.role` o `User.active` se valida en el middleware, pero debe incrementar `sessionVersion` para revocar los JWT y sesiones de renovación existentes.

## Simulación de solo lectura

Desde `Backend`, ejecutar `node scripts/simulate-subrole-transition.cjs`. El script verifica antes de conectarse que `MONGO_URI` apunte exactamente a `koinonia_synthetic_test_v2_local`, excluye fichas fusionadas y solo imprime conteos agregados. No actualiza Church, User ni sesiones. Los conteos distinguen representantes sin subrol, equipos sin administrador explícito, equipos que hoy dependen del fallback y equipos sin administrador incluso con el comportamiento actual.

## Matriz de permisos vigente

| Subrol | Ficha | Contenido y comunidades | Moderación | Visitas | Equipo |
|---|---:|---:|---:|---:|---:|
| Administrador | Sí | Sí | Sí | Sí | Sí |
| Moderador | No | No | Sí | Sí | No |
| Editor | No | Sí | No | No | No |
| Bienvenida | No | No | No | Sí | No |

El administrador global conserva su alcance global. Las pruebas aisladas de `Backend/test/church-subroles.test.js` cubren las denegaciones y concesiones por subrol, edición de equipo concurrente, visitas y moderación.

## Migración propuesta

1. Tomar una copia de respaldo y guardar el resultado agregado de la simulación.
2. Exportar cada equipo a una propuesta temporal que relacione iglesia, usuario, subrol actual o pendiente y justificación. Resolver los miembros sin rol con revisión administrativa; no convertirlos masivamente en administradores ni deducir el rol por el correo.
3. Antes de aplicar cada lote, validar que no haya duplicados, usuarios inactivos, roles inválidos ni iglesias activas cuyo equipo resultante carezca de administrador. Usar `metadata.version` como condición de concurrencia.
4. Aplicar lotes idempotentes con auditoría por iglesia; volver a simular y verificar permisos por ficha, equipo, visitas y moderación.
5. Mantener temporalmente el fallback solo para los miembros aún no migrados. Cuando el conteo llegue a cero, desplegar una fase que niegue por defecto a miembros sin fila explícita y monitorear rechazos antes de retirar el fallback definitivamente.

## Reversión

No ejecutar una reversión global ciega. Restaurar desde la copia de respaldo o revertir únicamente filas añadidas por el lote identificado, condicionando por versión y por la auditoría creada. Si se detecta pérdida de administrador, detener el lote siguiente, reasignar explícitamente un administrador revisado y confirmar su acceso antes de continuar. No borrar filas de rol previas al lote.

La simulación se mantiene como herramienta de solo lectura. La migración y su reversión no se ejecutan en este cambio.
