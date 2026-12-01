# Selección diversa de muestra v2 — 28/11/2026

Implementada política `public-prose-commune-diversity-v2`, aislada en Backend/scripts/prepare-church-selection.lab.cjs. La preparación y el adaptador local incluyen el hash de este selector entre las versiones; una muestra de una política anterior no se reutiliza silenciosamente.

Procedimiento: lectura de la copia autorizada; serialización pública existente; exclusiones de publicación, fusión y ficha editorial; detector de contactos; retirada de fragmentos location.* (ubicación conservada en contexto/filtros). Prioriza campos descriptivos hasta 80% del límite. El resto prioriza fichas sin prosa. Dentro de cada grupo: menor representación de comuna, más cuerpos textuales no vistos y desempate por ID. Prosa se define por campo, no por un umbral de calidad ni una clasificación doctrinal. No se traduce ni inventa contenido. La selección no es aleatoria ni representativa de iglesias reales.

## Comparación de vistas previas

| Medida                                | Anterior | Nueva |
| ------------------------------------- | -------: | ----: |
| Fichas                                |      100 |   100 |
| Comunas                               |        2 |    22 |
| Fragmentos                            |     1092 |   237 |
| Caracteres                            |   110103 | 25104 |
| Descripciones institucionales         |        2 |     4 |
| Total campos descriptivos             |        2 |     7 |
| Fragmentos geográficos independientes |      300 |     0 |
| Cuerpos distintos sin encabezado      |      343 |   113 |

La nueva selección incluye las cuatro fichas elegibles que tienen prosa; las otras 96 no tienen esos campos. Hay tres descripciones en inglés y una en español. Los siete fragmentos descriptivos incluyen textos muy breves: la presencia del campo no prueba profundidad ni calidad. La ficha Alma aporta descripción, características, declaración doctrinal y vida comunitaria. La falta de prosa sigue limitando evaluación temática; no se debe presentar como resuelta por aumentar comunas.

Universo elegible con texto no geográfico: 588 fichas de 22 comunas; cuatro con prosa. Exclusiones por iglesia: 140 no publicadas, una editorial, 793 sin texto público no geográfico, 488 fuera del límite. Además 4143 fragmentos geográficos omitidos y dos señales de campos ocultos: estos últimos son contadores por campo, no por iglesia.

Vista previa anterior preservada en outputs/search-sample-v2/preview-before-diversity.json. Nueva vista en preview.json/preview.md, con campos, procedencia, versiones, hashes y diversidad disponible/seleccionada. No existe corpus activo; 237 embeddings pendientes y hasta 60 peticiones de cuatro textos. La estimación anterior de tiempo para 1092 documentos ya no corresponde a este volumen.

## Ejecución

Se ejecutó `node Backend/scripts/prepare-search-sample-v2.cjs` sin --generate: primer intento con red restringida agotó tiempo; lectura autorizada fuera del sandbox completó. No se ejecutaron pruebas automáticas ni compilación en este bloque. Se revisó la salida de selección y sus textos descriptivos. Sin embeddings, escrituras MongoDB, modificaciones Church, activación pública, commit o despliegue.

Siguiente paso: revisar y aprobar los 237 fragmentos para generación local. Después medir recuperación con casos reservados, distinguiendo consultas basadas en etiquetas de las basadas en prosa. Para evaluar más temas hace falta enriquecer fichas con información real autorizada, no producir descripciones artificiales para mejorar las métricas.
