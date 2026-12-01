# Revisión inicial por reglas en v2

La pantalla solicita /review-rules y revalida los campos editables con /interpret. Solicitar una segunda lectura llama al modelo bajo demanda. Una revisión posterior, una edición o el reemplazo de la consulta invalidan la respuesta pendiente. Una sugerencia vigente necesita aplicación explícita, validación y confirmación. El recorrido de recuperación y explicación posterior sigue usando /query.

Se fijaron doce consultas en scripts/fixtures/review-first.json. Ejecutar desde la raíz node Backend/scripts/evaluate-review-first.cjs con lfm3:1.7b disponible en Ollama local en el puerto 11436. El script mide las dos peticiones HTTP hasta obtener la revisión validada, sin solicitar resultados. El recorrido previo incluye la espera de la propuesta opcional del modelo que acompañaba los campos iniciales. La comparación de aclaraciones toma los campos presentados inicialmente antes de cualquier intervención del usuario.

| Medición                                                     | Anterior | Reglas primero |
| ------------------------------------------------------------ | -------: | -------------: |
| Mediana hasta revisión validada por API                      |  6419 ms |          26 ms |
| Llamadas iniciales a Ollama                                  |       12 |              0 |
| Aclaraciones innecesarias en los campos iniciales            |        1 |              0 |
| Consultas parciales que siguieron pendientes                 |        4 |              4 |
| Requisitos descartados al habilitar búsqueda en esta muestra |        0 |              0 |

La lectura nueva recuperó denominación y comuna en la pregunta luterana en La Reina. En el caso de rampa y guardería nocturna se señaló el prefijo reconocido y se conservó toda la condición editable. El análisis parcial dentro de una cláusula solo intenta separar un prefijo en la primera conjunción y. Otras construcciones pueden quedar enteras como pendientes. El ahorro medido es el de la revisión inicial sin solicitar ayuda adicional. Los tiempos corresponden a una ejecución secuencial de API por consulta y recorrido. No incluyen pintura de pantalla ni permiten medir utilidad humana.

24 pruebas aprobadas con node --test Backend/test/review-first.test.js Backend/test/catalog-intent.test.js Backend/test/llm-rag.test.js Backend/test/search-manual-feedback.test.js. Incluyen entrega tardía después de editar, consulta consecutiva y respuesta vigente en una simulación del controlador, revisión explícita y conservación de evaluaciones. No se observó pérdida nueva en los doce casos. Falta verificar visualmente foco y presentación en una sesión interactiva.
