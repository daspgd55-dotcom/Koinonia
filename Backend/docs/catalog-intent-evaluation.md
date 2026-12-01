# Evaluación local del intérprete guiado por catálogo

La propuesta se revisa y se acepta en el laboratorio. El servidor coteja los filtros propuestos con cada cláusula original, conserva sus posiciones y comprueba campos, valores, polaridad y alternativas. Los filtros consultan la proyección pública. Un dato oculto o ausente deja el requisito sin confirmar. La selección de vocabulario reduce los candidatos cuando todas las cláusulas tienen una lectura determinada. Si queda alguna sin resolver, envía el vocabulario completo y conserva la cláusula. La certificación de la fuente aún depende de la gramática. Una paráfrasis comprensible puede exigir revisión manual.

Se reutilizan los valores de la ficha para comunas, denominaciones, ramas, idiomas, actividades, ministerios, grupos, prácticas doctrinales, estilos y accesibilidad. La cobertura corresponde a los campos comprobables. Por ejemplo, el idioma declarado por la iglesia no prueba el idioma de una reunión específica. La similitud temática tampoco demuestra un requisito doctrinal.

## Protocolo y resultados

El archivo Backend/scripts/fixtures/catalog-intent-split.json conserva consultas y expectativas. Se usaron tres casos de ajuste. La primera reserva contiene siete casos compartidos por el sistema anterior y la variante con catálogo completo. Para la selección adaptativa se reservó un segundo conjunto de seis casos. Las salidas en outputs/catalog-interpreter incluyen consulta, expectativa, criterios, intereses, respuesta de reglas, código, milisegundos, inventario de Ollama y hashes. Una propuesta se evaluó por sus filtros, alternativas e intereses. Una respuesta JSON con un requisito perdido no cuenta como acierto.

| Variante y grupo                      | Coincidencias con la expectativa | Mediana por consulta |
| ------------------------------------- | -------------------------------- | -------------------- |
| Sistema previo, primera reserva       | 6/7                              | 4,96 s               |
| Catálogo completo, misma reserva      | 5/7                              | 7,81 s               |
| Selección adaptativa, segunda reserva | 5/6                              | 7,05 s               |

La variante con catálogo completo perdió una combinación de denominación anglicana y comuna que antes se conservaba. Ambas versiones se abstuvieron en la consulta de culto en inglés. La expectativa congelada pedía aceptar el idioma general y voluntariado. Se mantuvo para contar resultados aunque el idioma general es evidencia insuficiente para el culto. En ajuste, el catálogo completo devolvió una propuesta pendiente de aclaración para la consulta metodista.

En la segunda reserva se conservaron las dos comunas alternativas y la exclusión de retiros, el ministerio de Matrimonios con un interés independiente y la combinación idioma Español y grupo de Adolescentes. Se bloquearon el requisito médico sin respaldo y la instrucción de ignorar condiciones. La pregunta adventista en Cerrillos podía resolverse pero falló por cobertura de cláusulas. Los tiempos estuvieron entre 5,40 y 12,58 s. Los grupos diferentes impiden atribuir una mejora de precisión o latencia a la selección adaptativa. La evaluación mide interpretación, no calidad de recomendaciones ni utilidad humana.

## Reproducción

Desde la raíz, con el modelo ya instalado lfm3:1.7b en Ollama local (127.0.0.1:11436), ejecutar node Backend/scripts/evaluate-catalog-intent.cjs after reserva2. La ejecución reemplaza el JSON de esa variante y grupo. El límite por llamada es 30 s. Las salidas before corresponden al servicio anterior y deben conservarse como línea base. No se requiere conexión a MongoDB ni se generan vectores.

Se ejecutó node --test Backend/test/catalog-intent.test.js Backend/test/llm-rag.test.js Backend/test/search-natural-church.test.js Backend/test/search-manual-feedback.test.js con 27 pruebas aprobadas. La prueba de API requirió acceso al puerto de loopback. Se comprobó conservación de restricciones, referencias de texto, rechazo de equivalencias no respaldadas, aceptación explícita y conservación de la revisión. La siguiente evaluación debería comparar ambas variantes en un mismo grupo nuevo y distinguir las aclaraciones justificadas de los rechazos de consultas resolubles.
