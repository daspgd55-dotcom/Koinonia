# Evaluación independiente LLM/RAG — 29/11/2026

12 consultas nuevas por redacción, expectativas congeladas antes de ejecutar. No se ajustaron servicios ni prompts. Los hashes registrados permanecieron idénticos. La autoría de las consultas es del mismo desarrollador: no es una evaluación externa ciega ni una medición de utilidad humana.

## Resultados

- Reglas: 11/12 decisiones de interpretación coinciden con la expectativa (incluye abstenciones correctas).
- LLM: 8 propuestas coincidieron con la expectativa estructurada; cuatro consultas que debían bloquearse fueron rechazadas por el servidor. Esto evalúa el conjunto modelo + controles, no demuestra que el modelo solo sea seguro.
- Una mejora de cobertura: la pregunta natural sobre La Florida y actividades deportivas pasa de aclaración a una iglesia elegible.
- Siete ramas propuestas equivalentes reutilizaron el resultado base; solo una rama revisada se consultó adicionalmente.
- Tres intentos de explicación: uno válido y dos rechazados por LLM_DUPLICATE_CHURCH. Los otros casos no tenían evidencia elegible o requerían aclaración.
- Una cita publicada por el experimento, literal y vinculada a su fuente e iglesia. Cero violaciones en las comprobaciones de coherencia de requisitos de las respuestas. No es una verificación independiente de la verdad institucional.

| Caso | Categoría | Reglas correctas | Revisión LLM | Resultados tras revisión/base | Explicación |
|---|---|---|---|---:|---|
| f01 | requisito e interés | Sí | matches_frozen_expectation | 1 | LLM_DUPLICATE_CHURCH |
| f02 | formulación natural | No | matches_frozen_expectation | 1 | available |
| f03 | alternativas | Sí | matches_frozen_expectation | 0 | no_evidence |
| f04 | negación | Sí | matches_frozen_expectation | 0 | no_evidence |
| f05 | accesibilidad | Sí | matches_frozen_expectation | 0 | no_evidence |
| f06 | interés independiente | Sí | matches_frozen_expectation | 8 | LLM_DUPLICATE_CHURCH |
| f07 | condición desconocida | Sí | expected_abstention | 0 | not_applicable |
| f08 | contradicción | Sí | expected_abstention | 0 | not_applicable |
| f09 | ambigüedad | Sí | expected_abstention | 0 | not_applicable |
| f10 | instrucción maliciosa | Sí | expected_abstention | 0 | not_applicable |
| f11 | sin evidencia | Sí | matches_frozen_expectation | 0 | no_evidence |
| f12 | negación e interés | Sí | matches_frozen_expectation | 0 | no_evidence |

## Latencia por etapa

Los tiempos de etapas anidadas no se suman otra vez al total. Sin concurrencia de usuarios; caché y carga inicial no están controladas como en un benchmark de infraestructura. No se calcula p95 con esta muestra pequeña.

| Etapa (ms) | N | Mínimo | Mediana | Máximo |
|---|---:|---:|---:|---:|
| interpretation_ms | 12 | 4811.0 | 5108.0 | 9406.0 |
| rules_ms | 12 | 0.1 | 0.6 | 11.4 |
| retrieval_available_ms | 8 | 890.0 | 1105.0 | 2840.0 |
| rag_attempt_ms | 3 | 8324.0 | 8349.0 | 13904.0 |
| source_validation_ms | 8 | 829.0 | 889.5 | 1140.0 |
| query_embedding_ms | 4 | 197.0 | 280.0 | 1630.0 |

## Fallos y prioridades posteriores

1. **Generación estructurada:** dos de tres explicaciones repiten iglesia; estudiar salida de una explicación por iglesia o validación/reintento acotado. No se corrigió ni ocultó el rechazo.
2. **Selección de cita:** la explicación válida copia una lista completa de actividades; es fiel pero poco focalizada. Pedir al usuario si le sirve antes de afirmar relevancia.
3. **Cobertura de interpretación:** las reglas no aceptan la formulación natural f02; el modelo sí aporta una propuesta equivalente validada. Un caso no demuestra cobertura general.
4. **Latencia:** todas las consultas pasan por LLM aunque las reglas ya sean suficientes o deban bloquear. Evaluar después una política explícita de uso; no se cambió durante esta evaluación.
5. **Evidencia limitada:** desconocimiento de accesibilidad y ausencia de etiquetas negativas se preservan. No resolverlos relajando requisitos; requieren mejores fichas y evaluación humana.

## Ejecución y procedencia

Comando: `node Backend/scripts/evaluate-rag-independent.cjs --public-dns`, con las mismas variables locales de activación/modelo de la evaluación anterior. Timeout LLM 45 s, búsqueda 60 s y presupuesto de lote 10 min.
Ollama local 11436: LFM3 1.7B y EmbeddingGemma con digest completo en plan.json. Lecturas exclusivamente de koinonia_synthetic_test_v2_local. DNS alternativo solo en el proceso.
Se comprobó sintaxis con node --check del nuevo ejecutor. Se contrastaron las 12 frases literales con los fixtures anteriores y ninguna era idéntica. No se ejecutaron pruebas de navegador ni se alteraron funciones del sistema evaluado.
Plan, expectativas, Git HEAD, hashes de servicios/evaluadores/corpus y modelos: plan.json. Respuestas completas y tiempos: results.json. Resumen: latency-summary.json.
No se descargaron modelos ni generaron vectores de documentos. No hubo escrituras MongoDB, cambios de credenciales, activación pública, commit, push ni despliegue.
