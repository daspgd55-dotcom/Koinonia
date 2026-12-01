# Revisión y medición acotada — 28/11/2026

## Estado de la fuente

No se pudo actualizar desde MongoDB: Backend/.env no existe en el checkout actual (ENOENT). Se solicitó la ruta de configuración, sin pedir secretos. No se cambió la vista previa ni se afirma vigencia actual. Se conservó copia preview-before-2026-11-28.json. Hash histórico revisado: 40e4c7a90368533fe0b6441a100f93b6b828c5aef8739e5cba8380bf96668f67. El script de preparación ahora informa nombre/código de error saneados, sin URI.

## Diversidad y utilidad

100 fichas seleccionadas por ID; todas marcadas testData. Solo Santiago y Ñuñoa. 1092 fragmentos, 110103 caracteres de texto; 160233 caracteres con prefijos del modelo. 343 cuerpos distintos tras quitar el contexto institucional: repetición considerable, no 1092 testimonios independientes.

300 fragmentos geográficos (27,5%), 790 fragmentos de etiquetas de identidad/doctrina/vida comunitaria y dos descripciones inglesas (0,18%). Las descripciones aluden a arquitectura/historia católica. No hay descripciones de vida comunitaria ni declaraciones doctrinales extensas en esta selección. Las etiquetas sirven para probar requisitos explícitos y variantes lingüísticas, pero no sustentan disponibilidad, frecuencia ni utilidad humana. No inferir esos servicios a partir de similitud.

Exclusiones históricas: 140 no publicadas, 1281 por límite de selección, una ficha editorial; dos señales de campos ocultos (no dos iglesias necesariamente). No hubo exclusiones por contactos detectadas en ese reporte; eso no prueba ausencia de datos personales en todo texto libre. El detector no sustituye revisión humana.

Recomendación: no generar todavía la muestra completa. Primero seleccionar por comunas y disponibilidad de texto público sustantivo, separar etiquetas de descripciones, mantener geografías como filtros/contexto y evitar indexarlas como documentos independientes salvo experimento explícito. No inventar texto para compensar falta de contenido. Conservar una muestra de fichas incompletas para comprobar abstención.

## Medición ejecutada

Ollama 0.40.17 iniciado en loopback 11435, CPU (CUDA_VISIBLE_DEVICES=-1), sin cambiar variables persistentes. embeddinggemma:latest, digest 85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1, 768 dimensiones. Inventario idéntico antes y después.

`node Backend/scripts/measure-v2-bounded.cjs`: exactamente 12 documentos, tres lotes de cuatro, sin reintentos. Selección deliberada incluye ambas descripciones, etiquetas y distintas longitudes; no es aleatoria. Hashes comprobados y vectores validados por servicio existente. No se guardaron vectores ni se creó active-vectors.json. Selección y métricas en outputs/search-sample-v2/measurement-2026-11-28/.

Lote 1: 6275 ms (carga del modelo 5715 ms), 236 tokens. Lote 2: 448 ms, 230 tokens. Lote 3: 261 ms, 117 tokens. Total: 6984 ms, 583 tokens reportados. Los tokens son de estos 12 textos, no del corpus.

Extrapolación sobre los dos lotes calientes: 84,8 s por caracteres o 96,8 s por cantidad de documentos, más unos 5,7 s de carga inicial. Orden de magnitud: 1,5–1,7 minutos de embeddings bajo condiciones similares. Reserva práctica sugerida 2–4 minutos, no intervalo estadístico ni garantía; excluye lectura MongoDB, revalidación, escritura, cambios de carga del equipo y posibles fallos. Solo ocho documentos calientes: estimación preliminar.

`git diff --check` correcto. Sin escritura remota, generación completa, activación pública ni despliegue. Actualización de la fuente pendiente exclusivamente de localizar la configuración autorizada.

## Actualización posterior: conexión restablecida

Tras completar el .env local y corregir IP Access List, se ejecutó prepare-search-sample-v2.cjs con lectura autorizada. La vista previa quedó actualizada desde koinonia_synthetic_test_v2_local: 100 fichas, 1092 documentos y 110103 caracteres. Comparación con la instantánea anterior: 0 textos nuevos/modificados. No se repitió la medición ni se generó el corpus completo. Las métricas anteriores siguen siendo una estimación acotada sobre esos textos, no una evaluación de pertinencia.
