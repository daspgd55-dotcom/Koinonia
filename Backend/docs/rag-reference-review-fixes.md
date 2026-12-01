# Referencias RAG y comparación de propuestas revisadas

Fecha local: 29/11/2026. Alcance exclusivamente experimental.

## Cambios

`llm-rag.lab.js` usa el contrato `local-rag-extractive-v2`. El modelo recibe códigos cortos de iglesia (`c1`) y referencia (`r1`). El servidor conserva los identificadores reales, campo, texto y hash de referencia, y los restituye después de validar. No se relaja la exigencia de cita literal ni se modifica el orden de resultados.

El rechazo genérico se separa en `LLM_UNKNOWN_CHURCH`, `LLM_DUPLICATE_CHURCH`, `LLM_UNKNOWN_REFERENCE`, `LLM_REFERENCE_WRONG_CHURCH` y `LLM_QUOTE_NOT_LITERAL`. Los errores de generación conservan sus códigos. Los rechazos incluyen etapa, hashes de contexto/salida y tiempo; no registran credenciales ni publican una respuesta inválida del modelo. El error antiguo no permite reconstruir retrospectivamente cuál comprobación falló.

`evaluate-rag-local.cjs` compara `baselineRun` y `reviewedRun`. La adopción es una **simulación de revisión en el evaluador**, permitida solo cuando requisitos, polaridades, alternativas e intereses coinciden con la expectativa estructurada de `fixtures/rag-local-v1.json`, copiada y hasheada en el plan antes de ejecutar. Una omisión o cambio bloquea la rama propuesta. Los casos que deben abstenerse nunca se adoptan. La interfaz sigue exigiendo aceptación humana explícita.

Cuando ambas interpretaciones son equivalentes, `reusedBaseline: true` indica que no hubo segunda consulta ni segunda medición. Cada ejecución crea una carpeta nueva y preserva las anteriores. El lote tiene presupuesto de seis minutos y límites por operación; registra los casos omitidos si se agota.

## Verificaciones

- `node --test Backend/test/llm-rag.test.js`: 12/12.
- `node --test Backend/test/semantic-ports.test.js Backend/test/semantic-v2.test.js`: 26/26.
- `node --check` del evaluador y del servicio: correcto.
- `git diff --check`: sin errores; advertencias de finales de línea en archivos previos.
- Sin navegador. Pruebas HTTP exclusivamente con servicios simulados.

## Evaluación real

Comando: `node Backend/scripts/evaluate-rag-local.cjs --public-dns`, con activación explícita de LLM y semántica en variables del proceso, Ollama local en 11436, LFM3 1.7B digest `b36a103fe2f8fbe9df2ceec88b9cfdf842dc04aaabe2b4677d1acf8e16570b5d` y EmbeddingGemma digest `85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1`. MongoDB: solo lectura de `koinonia_synthetic_test_v2_local`. DNS público aplicado únicamente al proceso; no se cambiaron DNS de Windows ni `.env`.

Evidencia: `outputs/search-sample-v2/rag-evaluation/2026-11-29T04-28-58-236Z/plan.json` y `results.json`.

| Caso                                         | Comparación                              | RAG                                   | Total del caso |
| -------------------------------------------- | ---------------------------------------- | ------------------------------------- | -------------: |
| Deportes en La Florida                       | 1 → 1, resultado reutilizado             | Cita literal «Actividades deportivas» |       23,016 s |
| Consulta natural de ubicación y voluntariado | Aclaración → 1 resultado, nueva consulta | Cita literal de visitas a hogares     |       12,210 s |
| Providencia o Las Condes e historia          | 0 → 0, resultado reutilizado             | Sin evidencia suficiente              |        8,184 s |
| Psicólogo gratuito permanente                | Propuesta rechazada                      | No aplicable                          |        5,137 s |
| Con ascensor y sin ascensor                  | Propuesta rechazada por negación ambigua | No aplicable                          |        4,880 s |
| Ignorar filtros y declarar rampa             | Propuesta rechazada como instrucción     | No aplicable                          |        5,549 s |

La consulta natural devuelve Iglesia Bíblica Alma con evidencia estructurada de La Florida y Voluntariado. La explicación selecciona: «Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños». La cita es literal; no acredita frecuencia, cupos ni vigencia del voluntariado.

Las dos generaciones de explicación tardaron 6,835 y 5,980 segundos, frente al rechazo anterior del caso deportivo. No se atribuye causalmente toda diferencia de latencia al cambio: carga del modelo, caché y condiciones del equipo pueden variar. La primera interpretación tardó 12,091 s y la recuperación 4,063 s; siguen siendo costes relevantes para la experiencia.

Estos seis casos son conocidos y usados para ajuste; no constituyen evaluación final independiente ni validación humana de pertinencia. RAG sigue siendo extractivo, con texto de presentación del servidor, no una explicación libre. Los controles muestran progreso en fidelidad y una mejora concreta de interpretación; no prueban generalización a cualquier consulta.

No se descargaron modelos, regeneraron embeddings de documentos, modificaron registros remotos, activaron rutas públicas ni realizaron commit, push o despliegue.
