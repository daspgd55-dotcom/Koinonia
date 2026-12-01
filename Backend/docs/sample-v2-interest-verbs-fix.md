# Correcciones de intereses y formas verbales — 28/11/2026

## Cambios experimentales

- `free-search-intent.lab.js`: un interés explícito puede aparecer solo; la pantalla ya define el contexto de búsqueda. Reconoce «me interesan» y «me atraen», además de sus formas singulares. Versión `free-search-intent-v2`.
- No convierte frases desconocidas ni obligaciones en intereses. El campo explícito de condiciones sigue bloqueando una preferencia mal ubicada. Las negaciones y contradicciones conservan la revisión necesaria.
- `search-topic-evidence.lab.js`: equivalencia acotada de la expresión «moverse hacia los de afuera», entre infinitivo y formas presentes. No usa truncamiento general de verbos ni equipara esa expresión con evangelismo u otra doctrina. Mantiene la cita original, campo y alias aplicado; método `controlled-concepts-v3`.
- Amplía abstención ante expresiones explícitas de intención futura. No pretende resolver toda la temporalidad del español.

## Verificación ejecutada

`node Backend/scripts/evaluate-interest-verbs.cjs`: 29 aserciones correctas sobre intereses aislados, alternativas de comuna, separación de requisitos, negaciones, contradicciones, formas verbales, planes futuros y no equivalencia Santa Cena/Eucaristía.

`node --test Backend/test/semantic-ports.test.js Backend/test/semantic-v2.test.js`: 23 pasaron inicialmente; tres comprobaciones HTTP fallaron por EACCES del aislamiento. Repetición de `semantic-v2.test.js` con acceso al loopback: 7/7 correctas. En total, las 26 comprobaciones distintas quedaron aprobadas. `git diff --check` sin errores (solo advertencias LF/CRLF en archivos previos).

Reevaluación sin red de las 12 respuestas reales previamente guardadas contra el corpus local: `outputs/search-sample-v2/real-evaluation/interest-verbs-comparison.json`.

- Los dos intereses deportivos dejan de pedir aclaración.
- Alma pasa de exploratoria a respaldo textual para «se muevan hacia los de afuera», gracias a la cita «Movernos hacia los de afuera».
- Criterios obligatorios idénticos en los doce casos. El resto de los grupos comparables conserva sus cantidades; terapia oncológica sigue sin apoyo y las contradicciones siguen bloqueadas.

Esta comparación reutiliza casos de ajuste conocidos, no constituye evaluación final independiente. No repite recuperación ni mide latencia nueva; tampoco verifica nuevamente la visibilidad en MongoDB. No demuestra utilidad humana ni certifica las afirmaciones de las fichas. El apoyo de la frase de Alma describe un propósito, no garantiza una actividad o servicio específico.

No se regeneraron vectores, no se escribieron datos remotos ni se activó búsqueda pública. Los cambios no alteran el contrato del modelo de embeddings ni los hashes de los documentos del corpus.
