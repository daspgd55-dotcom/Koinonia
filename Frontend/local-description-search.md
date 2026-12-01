# Activación local de búsqueda por descripción

Desde Frontend, npm.cmd run dev inicia la aplicación en 127.0.0.1:5173. Abre la ruta /#/descubrir (Para ti). El estado predeterminado es «Próximamente».

Para habilitar en una sesión PowerShell:

    $env:KOINONIA_LOCAL_DESCRIPTION_SEARCH = 'true'
    npm.cmd run dev

También puedes poner KOINONIA_LOCAL_DESCRIPTION_SEARCH=true en Frontend/.env.local y reiniciar Vite. Se exige modo development, servidor de desarrollo y origen HTTP(S) de loopback (localhost, IPv4 127/8 o IPv6 ::1). El valor habilita el formulario y su ruta local en Vite. Esta fase muestra «Desarrollo local»; al abrir «Describe lo que buscas» puedes enviar la frase con Buscar. Los diagnósticos aparecen agrupados en la consola de desarrollo.

Para desactivar en esa sesión, detén Vite, establece el valor a false y reinicia npm.cmd run dev. Para comprobar el estado predeterminado, elimina la variable de la sesión y de la configuración local.

Para comprobar producción incluso con la opción encendida:

    $env:KOINONIA_LOCAL_DESCRIPTION_SEARCH = 'true'
    npm.cmd run build
    npm.cmd run preview

Abre /#/descubrir en la dirección de loopback que imprime Vite. El estado debe ser «Próximamente». El laboratorio se inicia por separado; esta función no requiere iniciarlo para ninguna de estas verificaciones. El backend normal mantiene sus rutas actuales.

La comprobación automatizada se ejecuta desde la raíz con node Frontend/test/local-description-gate.mjs. Usa respuestas API simuladas, directorio temporal para la compilación y un navegador sin ventana.

## Contrato experimental

Con la opción local activa, Vite admite POST de mismo origen en /local/discovery-description con un único campo JSON, query (1–1000 caracteres). Reenvía únicamente esta ruta al laboratorio de loopback en el puerto 4601, sin cookies ni cabeceras Authorization. Para iniciar el laboratorio desde la raíz usa Backend/scripts/start-search-lab-v2.ps1 con el Ollama local y la copia autorizada configurados. El lector valida la base koinonia_synthetic_test_v2_local antes de consultar. La búsqueda usa embeddings locales de consulta y los vectores ya preparados.

La respuesta incluye status y data, una lista de filas con churchId y church, compatible con la tarjeta de descubrimiento. results significa que hay recomendaciones, empty indica que no se obtuvo evidencia suficiente, reformulate pide reformular la frase y unavailable comunica indisponibilidad. El objeto diagnostic es exclusivo del diagnóstico de desarrollo. Ningún filtro propuesto por el cliente forma parte del contrato. La revisión se calcula desde la frase original. La recuperación no espera ni dispara una explicación generativa. El cliente local devuelve superseded cuando otra búsqueda o cancelación invalida una respuesta pendiente.

Para ejecutar las comprobaciones aisladas desde la raíz: node --test Backend/test/discovery-description.test.js Backend/test/semantic-v2.test.js Backend/test/representative-search-lifecycle.test.js.

## Verificación de extremo a extremo

Desde PowerShell, con las dependencias del proyecto y Edge instalados:

    cd C:\Users\david\Documents\python\Koinonia
    node Frontend/test/local-description-e2e.mjs

El comando ejecuta ambas experiencias en puertos de loopback. En desarrollo atraviesa el navegador, el proxy de Vite, la ruta del laboratorio, la interpretación, la validación y la recuperación. Usa dos fichas en memoria, vectores sintéticos y una respuesta simulada para cargar el perfil público. KOINONIA_LOCAL_LAB_PORT permite reservar un puerto de prueba distinto del 4601; el destino sigue fijo en 127.0.0.1.

En Edge se recorren 1440 × 900 y 390 × 844 con movimiento reducido. En ambos tamaños se abre la sección con Enter, se llega al campo con Tab, se busca por comuna, doctrina, ascensor, deportes y dos intereses, y se abre con Enter el perfil de la iglesia devuelta. También se prueban falta de evidencia, reformulación, carga lenta, consultas consecutivas y reintento tras detener y reiniciar el servidor. ECONNREFUSED en el log de Vite durante la desconexión es esperado. Se comprueban el valor del campo, el mensaje de estado, el enlace y encabezado del perfil y la separación de los diagnósticos de desarrollo.

El mismo comando compila en un directorio temporal con KOINONIA_LOCAL_DESCRIPTION_SEARCH=true y sirve la compilación con vite preview. Revisa el aviso «Próximamente», el tráfico del navegador y el contador del laboratorio al expandir el apartado y sus ejemplos. El backend Express habitual se instancia aparte: POST a /api/discovery-description, /discovery-description y /local/discovery-description debe responder 404. La ejecución completa no requiere MongoDB, Ollama ni credenciales.

Para abrir manualmente el modo local usando la copia autorizada, con Ollama y los modelos del laboratorio ya disponibles en 11436, inicia el laboratorio desde la raíz:

    .\Backend\scripts\start-search-lab-v2.ps1 -OllamaPort 11436 -PublicDns

En otra ventana, desde la raíz, con el backend habitual de desarrollo configurado para la copia local:

    cd Frontend
    $env:KOINONIA_LOCAL_DESCRIPTION_SEARCH = 'true'
    npm.cmd run dev

Abre http://127.0.0.1:5173/#/descubrir. Para repetir la experiencia de producción manualmente sin conectar a servicios publicados, usa la prueba automatizada anterior, que intercepta las llamadas de la API pública.

Al buscar por descripción, las coincidencias ocupan la selección principal de Para ti. Cada tarjeta explica la coincidencia a partir de la ficha pública. Ver otra recorre la selección y los usuarios con sesión pueden guardar, descartar y deshacer. Volver a las sugerencias habituales recupera la selección ordinaria.
