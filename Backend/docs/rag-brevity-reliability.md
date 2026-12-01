# Fiabilidad y brevedad RAG — 29/11/2026

Contrato experimental `local-rag-extractive-v4`. Se mantienen interpretación, recuperación, requisitos y orden de iglesias.

## Solución

- Salida estructurada con una clave fija por iglesia: selección de un extracto o `null`. No hay arrays de explicaciones del modelo que puedan repetir una iglesia.
- El servidor prepara extractos literales de hasta 160 caracteres: elementos individuales en campos de listas conocidos y oraciones en prosa. No recorta automáticamente una cita larga.
- Si hay intereses, cada extracto ofrecido debe pasar la comprobación temática existente para todos ellos. Si no hay un extracto breve suficiente, se permite abstención. Esto puede reducir cobertura legítimamente; no se amplían equivalencias doctrinales.
- El LLM elige un identificador permitido por el esquema específico de esa iglesia. No vuelve a escribir las citas. El servidor recupera el texto original y revalida literalidad, referencia y pertenencia.
- La presentación sigue siendo extractiva, con texto del servidor. No se presenta como redacción libre del modelo ni como confirmación de disponibilidad de servicios.
- Límite de salida para explicaciones: 256 tokens; interpretación conserva 768. Se mantienen timeout, concurrencia y verificación de digest.

## Verificación

16 pruebas específicas de `Backend/test/llm-rag.test.js` aprobadas. Las 26 pruebas de `semantic-ports.test.js` y `semantic-v2.test.js` también pasaron durante este bloque. Comprobaciones de sintaxis y `git diff --check` correctas; advertencias LF/CRLF en archivos previos. No se utilizó navegador.

Comparación ejecutada mediante `node Backend/scripts/evaluate-rag-brevity.cjs`, con LFM3 local en 11436 y las variables de activación explícita del laboratorio. Usa exclusivamente respuestas históricas del corpus autorizado, sin MongoDB, sin embeddings nuevos y sin volver a comprobar visibilidad actual.

Se preservaron los ensayos intermedios: limitar el texto a 160 caracteres no bastó (una cita no literal y otra demasiado amplia); seleccionar extractos resolvió esos fallos, pero permitió inicialmente elegir «Retiros» para un interés social. El filtro temático de extractos corrigió ese caso sin cambiar los requisitos de búsqueda.

Resultado final: `outputs/search-sample-v2/rag-brevity/2026-11-29T04-46-42-881Z/results.json`. Plan, hash de fuente, hash del servicio e identidad del modelo en la misma carpeta.

| Caso conocido                              | Antes                         | Después                                                           | Tiempo de explicación |
| ------------------------------------------ | ----------------------------- | ----------------------------------------------------------------- | --------------------: |
| f01: retiros e interés en ayuda a familias | Rechazo por duplicación       | «Ayuda comunitaria»                                               |               5,544 s |
| f02: actividades deportivas en La Florida  | Lista completa de actividades | «Actividades deportivas»                                          |               7,675 s |
| f06: practicar deportes                    | Rechazo por duplicación       | Tres iglesias, cada una con «Deportes» o «Actividades deportivas» |               7,912 s |

Tres respuestas válidas y cinco citas literales, sin iglesias duplicadas. La mediana observada fue 7,675 s frente a 8,349 s en los tres intentos históricos; no es una comparación de rendimiento controlada (caché/carga del equipo pueden variar).

Estos casos ya son de ajuste y regresión: no se reutiliza la etiqueta de evaluación independiente. La selección semántica sigue siendo conservadora y requiere revisión humana de utilidad. «Ayuda comunitaria» respalda un tema general, no garantiza atención especializada a familias. No hubo escrituras remotas, descargas de modelos, activación pública, commit, push ni despliegue.
