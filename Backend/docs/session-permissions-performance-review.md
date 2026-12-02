# Sesiones, subroles y carga del frontend

Fecha: 2 de diciembre de 2026. Alcance local. No se aplicó migración ni se escribieron datos en MongoDB.

## Sesiones

- Los cambios administrativos de rol (asignación, promoción y edición de cuentas) y de actividad incrementan `sessionVersion` solo cuando cambia el acceso. JWT previos dejan de pasar `auth.middleware`; los refresh cookies guardan la versión y tampoco pueden renovar. Reactivar una cuenta vuelve a permitir un inicio de sesión nuevo, pero no revive tokens antiguos.
- MFA conserva su flujo actual. Sus cambios ya incrementaban la versión de sesión; la batería MFA aislada volvió a pasar.
- Cerrar sesión invalida primero la sesión local, elimina el recordatorio y transmite el cierre a otras pestañas mediante `BroadcastChannel` con evento `storage` de respaldo. La revocación remota se intenta después. Si falla el guardado, la red o el logout del servidor, el navegador queda desconectado.
- La renovación compara un contador local y una marca compartida de cierre antes de escribir el token. La carga tardía del perfil y el guardado de preferencias también comprueban generación, token y marca, evitando que una respuesta antigua reconstruya la cuenta después del cierre o de un nuevo inicio.
- En otro dispositivo el cambio de rol/actividad se hace efectivo en la siguiente solicitud protegida y bloquea la siguiente renovación; no depende del evento local entre pestañas.

## Roles explícitos

La tabla de permisos vigente y el procedimiento de migración/reversión están en `representative-subrole-transition.md`. La simulación agregada de solo lectura se ejecuta con `npm run audit:subroles` dentro de `Backend`. El programa exige que `MONGO_URI` apunte exactamente a `koinonia_synthetic_test_v2_local`; nunca admite otra base.

No se obtuvieron los conteos de esa copia: Atlas devolvió `querySrv ECONNREFUSED _mongodb._tcp.cluster0.vfteujz.mongodb.net`. No se intentó cambiar DNS ni apuntar a otra base. El script está listo para repetir cuando vuelva la conectividad. No hay recomendación de retirar aún el fallback a administrador: primero hay que obtener el informe, clasificar cada integrante y garantizar un administrador explícito por equipo.

## Cambios de rendimiento

- «Para ti» de invitado solicita `view=card`; las recomendaciones autenticadas seleccionan la misma proyección pública después de hacer el ranking con los datos requeridos. Las tarjetas conservan portada, descripción truncada, ubicación, denominación, actividades, reunión, acciones y orden.
- El formulario de Explorar ya no dispara la búsqueda inicial dos veces al montar ni consulta resultados mientras se muestra una ficha directa.
- La sección de testimonios reutiliza la ficha que ya cargó su pantalla, evitando una segunda lectura de `/churches/:id`.
- Leaflet y su CSS se cargan al entrar a vista de mapa, no al abrir Explorar o una ficha.
- El logo del encabezado usa WebP de 41.296 bytes frente al PNG de 1.263.740 bytes: reducción de 96,7%. `imageDelivery.js` sigue generando miniaturas adaptables para URL versionadas de Cloudinary; para otros proveedores conserva la URL original.

## Medición móvil local

Comando reproducible: desde `Backend`, ejecutar `node scripts/measure-mobile-pages.cjs`. Usa Chrome headless, viewport 390 × 844, el build local y una API sintética. Inicia y cierra su servidor en loopback; no usa la base ni servicios externos. «Peticiones» cuenta solicitudes observadas por el navegador; «red» cuenta recursos con bytes transferidos. «Tiempo» llega hasta que tarjeta/ficha e imagen principal se muestran. Una ejecución:

| Vista | Caché | Tiempo al contenido | Solicitudes | Con transferencia | Bytes transferidos | Solicitudes API |
|---|---|---:|---:|---:|---:|---:|
| Inicio | Fría | 215 ms | 11 | 11 | 802.502 | 2 |
| Inicio | Caliente | 161 ms | 11 | 9 | 209.444 | 2 |
| Explorar | Fría | 987 ms | 27 | 27 | 1.144.896 | 1 |
| Explorar | Caliente | 463 ms | 27 | 8 | 218.951 | 1 |
| Para ti | Fría | 455 ms | 15 | 15 | 855.563 | 1 |
| Para ti | Caliente | 450 ms | 15 | 8 | 226.855 | 1 |
| Ficha directa | Fría | 471 ms | 35 | 31 | 1.149.450 | 5 |
| Ficha directa | Caliente | 489 ms | 36 | 12 | 223.505 | 5 |

En el fixture sintético de 12 fichas, la proyección de tarjeta ocupó 11.848 bytes frente a 60.580 bytes del objeto público completo (48.732 bytes menos, 80,4%). La consulta duplicada de Explorar bajó de 2 a 1 y la ficha directa bajó de 7 a 5 solicitudes API. Las mediciones de tiempo son una sola pasada local, sensibles a la carga del equipo; los bytes y la cantidad de rutas son más estables. No representan datos ni rendimiento de Render.

La misma ejecución abrió dos pestañas, falló deliberadamente el guardado con HTTP 500 y simuló un error de red en el logout: ambas eliminaron el token local; el endpoint remoto no recibió ninguna solicitud en ese caso.

## Verificación ejecutada

`node --test --test-concurrency=1 Backend/test/church-subroles.test.js Backend/test/mfa.test.js`: 12 pruebas aprobadas. Incluye ascenso, baja, desactivación/reactivación, JWT anterior, dos refresh cookies de dispositivos, inscripción/revocación MFA, permisos de ficha/equipo/visitas/moderación y concurrencia de asignaciones. Dos contratos antiguos del fixture MFA usaban `email`; se actualizaron a `identifier`, que es el campo del contrato actual.

`npm run build` en `Frontend`: compilación aprobada. `node scripts/measure-mobile-pages.cjs`: recorrido móvil de Inicio, Explorar, Para ti y ficha directa, con caché fría/caliente y cierre local fallido entre dos pestañas.
