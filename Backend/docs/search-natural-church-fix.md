# Consultas naturales y denominaciones — 29/11/2026

El laboratorio aceptaba comunas pero no denominaciones como condición estructurada. Además exigía formas introductorias demasiado rígidas. Una propuesta de ubicación podía parecer válida aunque omitiera «presbiteriana», porque esa palabra no estaba reconocida por las reglas.

Se incorporó `christianIdentity.denomination` al contrato de requisitos y al vocabulario, usando los valores de `Frontend/src/catalog.js`. La comprobación usa el campo público exacto, con normalización de mayúsculas y acentos; no infiere denominación por nombre de iglesia, ni equipara tradiciones. Dato ausente o «Por confirmar» no satisface el requisito.

Se admiten introducciones «Iglesia…», «Una iglesia…», «Busco iglesia…» y el contexto «iglesia cristiana…». Desconocidos, negaciones y contradicciones siguen sujetos a aclaración. Las propuestas LLM se comparan con los requisitos reconocidos, incluyendo ahora denominación; no pueden omitirla ni sustituirla silenciosamente.

Las frases reportadas de Bautista/Presbiteriana en Puente Alto, Providencia, Macul y La Florida conservan ambos requisitos. «Una iglesia donde evangelicen» exige el ministerio declarado Evangelismo. La expresión de disposición espiritual «iglesia donde amen a Dios» se admite como interés «amar a Dios», sin afirmar que exista una medida objetiva del amor de una congregación. No se habilita una conversión general de condiciones desconocidas a intereses.

La interfaz muestra Denominación y diferencia una propuesta LLM fallida de una interpretación por reglas que sí permite continuar. El código técnico queda en un desplegable. Es necesario reiniciar el laboratorio y recargar la página.

Verificación: 48 pruebas de `search-natural-church.test.js`, `llm-rag.test.js`, `semantic-ports.test.js` y `semantic-v2.test.js` aprobadas; 29 comprobaciones de `evaluate-interest-verbs.cjs` aprobadas. Sintaxis de interfaz y `git diff --check` correctas. Pruebas con datos aislados/servicios simulados, sin navegador ni consultas reales nuevas de MongoDB/Ollama. No se garantiza que la muestra contenga una iglesia elegible para cada combinación solicitada.

No se regeneraron embeddings ni se modificaron fichas, credenciales o políticas públicas. No hubo commit, push ni despliegue.
