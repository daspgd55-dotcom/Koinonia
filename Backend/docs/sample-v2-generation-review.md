# Aprobación y generación local — 28/11/2026

Se revisaron los títulos y los 113 cuerpos textuales únicos que componen los 237 fragmentos. No se observaron contactos ni datos personales evidentes en esa lectura. Se aprobaron solo para experimentación local, no como verificación institucional. Se conservaron las etiquetas sintéticas, inconsistencias entre denominación y descripción, valores «Por confirmar» y descripciones inglesas; deben tratarse como limitaciones al evaluar resultados, no como hechos confirmados.

Aprobación ligada al plan f5ea2bad35294dbc82800ed0cf2743d6f541ec91944dcbab98601f51999c96fe y a sus 237 IDs en outputs/search-sample-v2/review-approval.json.

Ejecutado: node Backend/scripts/prepare-search-sample-v2.cjs --generate. Solo lectura de koinonia_synthetic_test_v2_local; generación con embeddinggemma:latest en Ollama loopback 11435. El script comprobó identidad del modelo, plan revisado y fuente antes de generar, y fuente/modelo otra vez antes de guardar. Finalizó correctamente: 237 vectores, 0 retirados. Archivo activo local creado a las 12:51:12 de America/Santiago.

Validación posterior mediante validateSample y comparación con la aprobación: 237 documentos, 100 fichas, 768 dimensiones; versiones, hashes de texto/entrada, IDs, vectores finitos y aprobación coincidentes. Sin pruebas de recuperación ni evaluación de pertinencia en este bloque. La generación de vectores no acredita calidad de búsqueda.

Archivo: outputs/search-sample-v2/active-vectors.json. No se crearon colecciones ni índices remotos, no se modificó Church, no se activó SEMANTIC_SEARCH_ENABLED ni se desplegó. Ollama iniciado para esta tarea se detuvo al finalizar.

Siguiente paso: habilitar temporalmente el laboratorio v2 local y ejecutar consultas reservadas, midiendo latencia y separando cumplimiento obligatorio, apoyo temático y valoración humana. Mantener la app pública desactivada.
