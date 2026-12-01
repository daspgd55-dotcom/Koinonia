# Evaluación de utilidad con la muestra v2

Diez consultas con expectativas fijadas antes de la ejecución. Se usó la revisión por reglas y se simuló la confirmación para recuperar resultados. Los tiempos son de servicios locales, con lectura de la copia autorizada. Las fichas son de la muestra piloto.

## Diagnóstico por etapa

Las diez revisiones conservaron el requisito y el interés previstos. La recuperación respondió diez veces. Nueve consultas solo produjeron candidatos exploratorios. En deportes, la ficha enumera actividades deportivas y el comprobador exigió también el término «otra». Es una posible abstención excesiva. En bicicletas e hidroponía se esperaba evidencia específica y la abstención es compatible con la expectativa. Un resultado exploratorio cumple los filtros comprobables pero carece de respaldo temático suficiente. Un requisito desconocido indica información insuficiente. Un requisito incumplido tiene evidencia en contra según la regla del campo.

RAG generó una sola explicación. La cita «Retiros» pertenece al campo público de actividades de la misma iglesia. La ficha deja sin confirmar fechas y disponibilidad. Con un único ejemplo generado, el beneficio de la explicación sigue pendiente de evaluación humana.

## Tiempos y resultados

| Caso | Revisión ms | Recuperación ms | RAG ms | Recomendaciones conservadas |
|---|---:|---:|---:|---:|
| 1 | 21.2 | 4604 | 0.4 | 0 |
| 2 | 2.7 | 1032 | 0.1 | 0 |
| 3 | 1.0 | 1060 | 0.1 | 0 |
| 4 | 4.1 | 1158 | 0.1 | 0 |
| 5 | 1.7 | 1045 | 7622.1 | 1 |
| 6 | 3.2 | 1037 | 0.1 | 0 |
| 7 | 1.9 | 1112 | 0.1 | 0 |
| 8 | 0.5 | 1140 | 0.1 | 0 |
| 9 | 0.5 | 1081 | 0.1 | 0 |
| 10 | 1.5 | 1149 | 0.1 | 0 |

En las nueve abstenciones, el tiempo de RAG corresponde a detectar que faltaba evidencia. No hubo generación.

## Selección para calificar

Revisa los casos 5, 1 y 8 de abajo. Para cada uno anota **utilidad del resultado o abstención** (útil, parcial o insuficiente), **¿la explicación ayudó a decidir?** (sí, en parte, no o sin explicación) y **qué dato faltó**. Las tres respuestas quedan pendientes.

### 1. Busco iglesia en La Florida; me interesa participar en deportes con otras personas

Requisito: La Florida. Interés: deportes. Evidencia suficiente: Actividad deportiva concreta. Insuficiente: Solo convivencia o jóvenes.

- **Iglesia Bíblica Alma** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales · Explicación: sin generación
- **IGLESIA CRISTIANA PENTECOSTAL DE CHILE** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Pentecostal · Explicación: sin generación
- **Décima Iglesia Presbiteriana La Paz de Cristo** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Presbiteriana · Explicación: sin generación

### 2. Busco iglesia en La Florida; me gustaría conocer los orígenes de la congregación

Requisito: La Florida. Interés: historia. Evidencia suficiente: Fundación u otro episodio histórico. Insuficiente: Declaración de misión.

- **Iglesia Bíblica Alma** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Sobre la iglesia: A: Amar a otros como Cristo nos ama L: Liderando hacia la madurez Espiritual M: Movernos hacia los de afuera, para que juntos A: Adoremos a Dios con nuestras vidas Una comunidad que busca crear una revolución de amor. Con el amor que Dios ha derramado para todo el mundo. · Explicación: sin generación
- **IGLESIA CRISTIANA PENTECOSTAL DE CHILE** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Pentecostal · Explicación: sin generación
- **Local Guillermo El Conquistador IEP La Florida** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Por confirmar · Explicación: sin generación

### 3. Me interesa colaborar en voluntariado con el barrio

Requisito: Ninguno. Interés: voluntariado barrial. Evidencia suficiente: Acción voluntaria dirigida al barrio. Insuficiente: Mención general de solidaridad.

- **Iglesia San Miguel Arcángel** (Exploratorio).  · Fragmento: Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades · Explicación: sin generación
- **Capilla** (Exploratorio).  · Fragmento: Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza · Explicación: sin generación
- **Gratitud nacional** (Exploratorio).  · Fragmento: Actividades: Evangelismo, Voluntariado, Ayuda social · Explicación: sin generación

### 4. Busco iglesia en Providencia o Macul; me interesa participar en un coro

Requisito: Providencia o Macul. Interés: coro. Evidencia suficiente: Coro con participación descrita. Insuficiente: Solo música en reuniones.

- **Augustinians Monastery** (Exploratorio). location.commune = ['Providencia', 'Macul'] (satisfied) · Fragmento: Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship · Explicación: sin generación
- **Iglesia Evangelica** (Exploratorio). location.commune = ['Providencia', 'Macul'] (satisfied) · Fragmento: Rama cristiana: Evangélica · Explicación: sin generación

### 5. Busco iglesia bautista; me interesa participar en retiros

Requisito: Bautista. Interés: retiros. Evidencia suficiente: Retiro mencionado explícitamente. Insuficiente: Reunión habitual.

- **Iglesia Bíblica Alma** (Recomendación). christianIdentity.denomination = Bautista (satisfied) · Fragmento: Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales · Explicación: La ficha declara: «Retiros».
- **Iglesia Bíblica Bautista Refugio Los Guindos** (Exploratorio). christianIdentity.denomination = Bautista (satisfied) · Fragmento: Denominación: Bautista · Explicación: sin generación
- **Hnas Terciarias Misioneras Franciscanas** (Exploratorio). christianIdentity.denomination = Bautista (satisfied) · Fragmento: Actividades: Reuniones de Alabanza, Evangelismo, Confraternidades, Cursos / institutos · Explicación: sin generación

### 6. Busco iglesia en Puente Alto; me gustaría ayudar en un comedor comunitario

Requisito: Puente Alto. Interés: comedor comunitario. Evidencia suficiente: Servicio de alimentación comunitaria. Insuficiente: Ayuda social genérica.

- **IGLESIA EVANGELICA ASAMBLEA DE DIOS** (Exploratorio). location.commune = Puente Alto (satisfied) · Fragmento: Denominación: Asambleas de Dios · Explicación: sin generación
- **IGLESIA PENTECOSTAL CENTRO MISIONERO CRISTIANO** (Exploratorio). location.commune = Puente Alto (satisfied) · Fragmento: Denominación: Pentecostal · Explicación: sin generación
- **Iglesia adventista poder de la oración** (Exploratorio). location.commune = Puente Alto (satisfied) · Fragmento: Denominación: Adventista · Explicación: sin generación

### 7. Busco iglesia con ministerio de Oración; me interesa orar con otros

Requisito: Ministerio de Oración. Interés: oración grupal. Evidencia suficiente: Espacio colectivo de oración. Insuficiente: Mención individual de orar.

- **Hnas Terciarias Misioneras Franciscanas** (Exploratorio). community.ministries = Oración (satisfied) · Fragmento: Ministerios: Música / alabanza, Misiones, Deportes, Oración, Adultos mayores, Formación bíblica · Explicación: sin generación
- **Primera Iglesia Metodista** (Exploratorio). community.ministries = Oración (satisfied) · Fragmento: Ministerios: Misiones, Jóvenes, Oración, Formación bíblica · Explicación: sin generación
- **Iglesia San Miguel Arcángel** (Exploratorio). community.ministries = Oración (satisfied) · Fragmento: Ministerios: Familias, Acción social, Jóvenes, Oración, Streaming · Explicación: sin generación

### 8. Me interesa aprender a reparar bicicletas en talleres comunitarios

Requisito: Ninguno. Interés: taller de bicicletas. Evidencia suficiente: Taller de reparación de bicicletas. Insuficiente: Actividad deportiva o taller sin tema.

- **Iglesia Bíblica Alma** (Exploratorio).  · Fragmento: Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños · Explicación: sin generación
- **ARM Santiago** (Exploratorio).  · Fragmento: Ministerios: Ayuda comunitaria, Jóvenes · Explicación: sin generación
- **Parroquia de la Veracruz** (Exploratorio).  · Fragmento: Ministerios: Jóvenes, Ayuda comunitaria, Matrimonios, Formación bíblica, Evangelismo · Explicación: sin generación

### 9. Me gustaría participar en un huerto hidropónico comunitario

Requisito: Ninguno. Interés: huerto hidropónico. Evidencia suficiente: Cultivo hidropónico comunitario. Insuficiente: Jardín o actividad vecinal.

- **Fundacion Esperanza De Vida** (Exploratorio).  · Fragmento: Grupos: Adolescentes, Jóvenes, Familias intergeneracionales, Adultos mayores · Explicación: sin generación
- **Iglesia pentecostal misión sol de justicia** (Exploratorio).  · Fragmento: Denominación: Pentecostal · Explicación: sin generación
- **Iglesia Bíblica Alma** (Exploratorio).  · Fragmento: Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños · Explicación: sin generación

### 10. Busco iglesia en La Florida; me interesa el evangelismo fuera del templo

Requisito: La Florida. Interés: evangelismo fuera del templo. Evidencia suficiente: Acción explícita de evangelización exterior. Insuficiente: Solo mención de amor o alcance.

- **Iglesia Bíblica Alma** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Doctrinas y prácticas: Autoridad de las Escrituras, Predicación, Culto contemporáneo, Evangelización, Formación bíblica, Bautismo de creyentes, Misiones · Explicación: sin generación
- **IGLESIA CRISTIANA PENTECOSTAL DE CHILE** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Pentecostal · Explicación: sin generación
- **Iglesia Pentecostal Apostolica** (Exploratorio). location.commune = La Florida (satisfied) · Fragmento: Denominación: Pentecostal · Explicación: sin generación
