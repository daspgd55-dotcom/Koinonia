# Consultas reales v2 — 28 de noviembre de 2026

Se ejecutaron 12 consultas secuenciales contra el servicio real del laboratorio, con la copia autorizada `koinonia_synthetic_test_v2_local` (solo lectura), el corpus local de 237 fragmentos/100 iglesias y Ollama 0.40.17. No se modificó Church ni se generaron embeddings de documentos. Se generaron únicamente vectores de consulta cuando había candidatos elegibles.

## Reproducción y alcance

Expectativas fijadas en `outputs/search-sample-v2/real-evaluation/plan.json` antes de consultar; su hash está en `results.json`. Ejecutor: `Backend/scripts/evaluate-v2-real.cjs`. Este bloque es diagnóstico: no se ajustaron reglas con los resultados ni se presenta como evaluación ciega independiente. No usa Qwen/LFM: interpretación determinista y EmbeddingGemma para recuperación.

1. Iniciar Ollama local con `OLLAMA_HOST=127.0.0.1:11436`, `CUDA_VISIBLE_DEVICES=-1`, `OLLAMA_GO_TEMPLATE=false`, `OLLAMA_NO_CLOUD=true`.
2. En otra PowerShell, establecer `$env:SEMANTIC_OLLAMA_URL='http://127.0.0.1:11436'`.
3. Desde la raíz ejecutar `node Backend/scripts/evaluate-v2-real.cjs`.

El ejecutor activa exclusivamente su instancia del servicio, timeout 60 segundos, concurrencia 1, límite externo 65 segundos por caso, digest esperado `85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1`. No cambia `.env`. Los resultados se sobrescriben al repetir: copiar la carpeta antes de comparar nuevas versiones.

Los primeros intentos HTTP al puerto 4601 no conectaron; no son medidas del buscador. La primera ejecución directa tampoco alcanzó al Ollama inicial: se conserva en `connectivity-attempt.json`. Se inició una instancia separada en 11436 y se completó la evaluación directa con el mismo servicio, repositorio y separación de canales del endpoint. No se comprobó navegación del navegador ni latencia HTTP de extremo a extremo en este bloque.

## Resultados

| Caso                                       | Resultado observado                                                   | Tiempo ms |
| ------------------------------------------ | --------------------------------------------------------------------- | --------: |
| La Florida                                 | 6 aceptadas; 94 excluidas por comuna                                  |      6109 |
| La Florida + moverse hacia los de afuera   | Alma primera exploratoria; ninguna con apoyo confirmado               |      1286 |
| Ñuñoa o Macul                              | 6 aceptadas exclusivamente en esas comunas                            |      2015 |
| La Florida + ayudar a familias necesitadas | Alma con apoyo social textual; otras 5 exploratorias                  |      1829 |
| Me gustaría hacer deportes                 | Aclaración indebida: interés también acaba como condición desconocida |         1 |
| Me interesan las actividades deportivas    | Aclaración indebida: no reconoce el interés aislado                   |         0 |
| La Florida con rampa                       | 6 desconocidas; 94 no cumplen comuna                                  |       982 |
| La Florida sin diezmo                      | 6 desconocidas; no interpreta etiqueta ausente como ausencia real     |      1155 |
| Con diezmo y sin diezmo                    | Pide aclaración                                                       |         1 |
| La Florida + terapia oncológica gratuita   | Ninguna respaldada; 6 exploratorias                                   |      1352 |
| Estacionamiento vigilado obligatorio       | Pide aclaración; no elimina la condición                              |         0 |
| La Florida repetida                        | Mismos seis resultados y orden                                        |      1428 |

Los 8 casos ejecutables devolvieron `available`, sin fragmentos retirados por cambios de visibilidad/hash. Cuatro quedaron en aclaración; dos son abstenciones correctas y dos fallos de interpretación. Se comprobaron con aserciones sobre el JSON las comunas devueltas, que cada condición de resultados aceptados/exploratorios figure satisfecha y la estabilidad de la consulta repetida. Estas aserciones comprueban coherencia de la respuesta, no una auditoría independiente de la verdad de los datos.

Latencia del servicio completo, incluyendo lectura/validación de MongoDB y, cuando corresponde, embedding: primera consulta 6,109 s; siete consultas posteriores ejecutables entre 0,982 y 2,015 s, mediana 1,352 s. Rampa/negación no necesitaron vector al no tener candidatos válidos. Entre las cinco consultas calientes con candidatos, rango 1,286–2,015 s, mediana 1,428 s. La primera incluye posible carga del modelo; no se instrumentaron fases para atribuir exactamente su demora. Son muestras pequeñas, sin carga concurrente: no un SLA ni p95 representativo.

## Relevancia y prioridades

1. **Interpretación de intereses independientes:** corregir el caso sin requisitos antes de ampliar el catálogo. Las dos frases deportivas fallan antes de recuperar; no es un fallo del modelo de embeddings.
2. **Equivalencia morfológica:** Alma se recupera primera para «se muevan hacia los de afuera», pero el verificador exige `muevan` y la fuente dice `Movernos`. La similitud fue 0,212; no se aplicó umbral arbitrario. Hay evidencia editorialmente pertinente del propósito de apertura, sin demostrar una actividad concreta. Mejorar equivalencia sin inventar doctrina ni servicios.
3. **Precisar el alcance del apoyo social:** «Ayuda social» y «Ayuda comunitaria» respaldan el tema general; no acreditan atención específica a familias necesitadas ni disponibilidad actual. El rótulo debe mantener esa distinción.
4. **Enriquecer las fuentes:** solo cuatro iglesias de la muestra tienen prosa extensa. Las coincidencias geográficas son correctas, pero no prueban utilidad del orden entre iglesias. Hace falta evaluación por personas con necesidades reales y datos verificados antes de afirmar relevancia útil.

La ausencia de evidencia médica produjo abstención temática correcta; las seis fichas exploratorias no deben leerse como recomendaciones de terapia. Se mantuvo todo experimental, sin correo, escrituras remotas, cambios públicos, commit, push ni despliegue.
