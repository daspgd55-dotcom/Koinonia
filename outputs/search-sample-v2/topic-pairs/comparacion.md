# Respaldo temático en pares de consultas

Las expectativas quedaron en Backend/scripts/fixtures/topic-pairs-v2.json antes de la comparación. Cada fila fija una etiqueta pública, una expresión base que debería recibir respaldo y una variante con su expectativa. El evaluador lee el primer fragmento del corpus v2 con esa etiqueta. Cinco pares se usaron para ajuste y siete para la comparación final. Las frases son distintas y comparten categorías y construcciones lingüísticas. Es una prueba dirigida del comprobador sobre fuentes conocidas.

| Grupo | Decisiones | Antes, omisiones / aceptaciones indebidas | Después |
| --- | ---: | ---: | ---: |
| Ajuste | 10 | 2 / 0 | 0 / 0 |
| Reserva | 14 | 2 / 0 | 0 / 0 |

El cambio conserva los calificadores que siguen a una expresión genérica de compañía. Compara cada actividad por separado cuando el campo contiene una lista de etiquetas reconocidas. Por ejemplo, una lista con cursos y evangelismo aporta apoyo parcial a «cursos de evangelismo». El sistema no puede establecer que el curso trate ese tema. Las listas libres con valores ajenos al catálogo todavía se analizan como texto. La coincidencia léxica por sí sola puede pasar por alto relaciones de significado en texto libre.

Para reproducir el diagnóstico actual, ejecutar desde la raíz node Backend/scripts/evaluate-topic-pairs.cjs ajuste y después el mismo comando con reserva. Los cuatro archivos before/after conservan las decisiones, los hashes y los fragmentos usados.

La repetición de las diez búsquedas anteriores en la copia autorizada (ejecuciones locales 21-58-58 y 23-38-34 UTC) recuperó una recomendación adicional en deportes. El caso de retiros conservó su recomendación y los otros ocho siguieron sin apoyo temático suficiente. La ficha respalda la actividad declarada. La utilidad y la disponibilidad concreta de participar quedan por evaluar. Pasaron las 26 pruebas de semantic-v2, catalog-intent y llm-rag, más las 29 comprobaciones aisladas de evaluate-interest-verbs. Se verificó sintaxis del JS de interfaz sin abrir navegador.
