# Cobertura y diagnóstico doctrinal del laboratorio v2

Se fijaron 18 consultas en el archivo doctrine-diagnostic.json de fixtures antes de medir la línea base. Se ejecutaron en ambas versiones con el mismo hash del corpus y los mismos conteos públicos. Cada ejecución leyó la copia autorizada una vez y reutilizó esa instantánea para comparar los criterios. Las consultas completas pasaron por la recuperación local. Las pendientes se evaluaron en revisión, sin búsqueda. No se recalcularon vectores de fichas.

## Cobertura pública

100 fichas elegibles, 15 con etiquetas y 85 sin etiquetas públicas. El serializador contempla privacidad separada para soteriología y escatología. No proporciona un indicador de sección oculta para la lista de características. Los datos permiten medir cobertura visible, sin atribuir las ausencias a una decisión de ocultar.

| Etiqueta | Fichas que la declaran |
|---|---:|
| Diezmo | 0 |
| Dones espirituales | 0 |
| Separación de Iglesia y Estado | 0 |
| Santa Trinidad | 0 |
| Sola Scriptura | 0 |
| Autoridad de las Escrituras | 7 |
| Sacramentos / ordenanzas | 3 |
| Bautismo infantil | 2 |
| Bautismo de creyentes | 3 |
| Santa Cena | 3 |
| Eucaristía | 1 |
| Predicación | 7 |
| Culto litúrgico | 1 |
| Culto contemporáneo | 7 |
| Prácticas carismáticas | 6 |
| Evangelización | 4 |
| Misiones | 5 |
| Formación bíblica | 5 |

## Comparación por consulta

La línea base reproduce los avisos doctrinales de revisión existentes antes del cambio. En las búsquedas sin coincidencias la respuesta anterior carecía de un diagnóstico específico.

| Consulta | Antes | Después |
|---|---|---|
| Busco iglesia en Macul que crea en la Trinidad | generic | unconfirmed |
| Quisiera una iglesia en San Miguel que profese Sola Scriptura | generic | unconfirmed |
| Una iglesia en La Reina que afirme la autoridad de las Escrituras | generic | unconfirmed |
| Busco iglesia en Pirque con Santa Cena | vacío sin diagnóstico | location |
| Busco iglesia en Lo Prado con Diezmo | vacío sin diagnóstico | unconfirmed |
| Una iglesia en Lo Espejo que practique bautismo infantil | vacío sin diagnóstico | location |
| Quisiera una iglesia que enseñe misiones | 5 resultados | 5 resultados |
| Necesito iglesia con separación de Iglesia y Estado | vacío sin diagnóstico | unconfirmed |
| Busco iglesia sin Eucaristía en Providencia | vacío sin diagnóstico | unverifiable |
| Una iglesia que no profese Sola Scriptura | vacío sin diagnóstico | unverifiable |
| Necesito iglesia en Maipú sin culto contemporáneo | vacío sin diagnóstico | unverifiable |
| Busco iglesia en Ñuñoa y que no sea de prosperidad | unverifiable | unverifiable |
| Iglesia en Cerrillos; que no enseñe teología de la prosperidad | unverifiable | unverifiable |
| Busco iglesia en Santiago y que sea de sana doctrina | ambiguous | ambiguous |
| Iglesia en Puente Alto; quiero una iglesia doctrinalmente sana | generic | ambiguous |
| Que sea fiel a la sana doctrina bíblica | ambiguous | ambiguous |
| Busco iglesia en Macul o La Florida con formación bíblica | 1 resultados | 1 resultados |
| Busco iglesia en Santiago con Santa Trinidad y Sola Scriptura | vacío sin diagnóstico | unconfirmed |

Seis búsquedas quedaron sin confirmación doctrinal, cinco tuvieron exclusiones no verificables, tres requirieron precisar la expresión y dos quedaron sin candidatos públicos por ubicación. Dos controles positivos conservaron sus resultados. Tres requisitos que seguían a la comuna con un verbo de creencia pasaron de aclaración genérica a evaluación efectiva. Los conteos caracterizan esta muestra dirigida. No se hizo un recorrido visual en navegador.
