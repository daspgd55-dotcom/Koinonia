# Cien búsquedas descriptivas en la muestra v2

Cada consulta pasó por la revisión local por reglas. Las revisiones completas se confirmaron para recuperar resultados y solicitar la explicación extractiva. Se conservó la consulta original. La segunda interpretación opcional del LLM no forma parte de este recorrido. El lote está construido para diagnóstico y pondera diez familias por igual. Los porcentajes no estiman el comportamiento de usuarios reales.

| Familia | Con apoyo | Solo exploratorios | Sin candidatos | Aclaración | Error técnico |
|---|---:|---:|---:|---:|---:|
| actividad | 3 | 6 | 0 | 1 | 0 |
| música | 1 | 9 | 0 | 0 | 0 |
| servicio | 3 | 7 | 0 | 0 | 0 |
| aprendizaje | 2 | 8 | 0 | 0 | 0 |
| territorio | 1 | 9 | 0 | 0 | 0 |
| identidad | 2 | 8 | 0 | 0 | 0 |
| alternativas | 2 | 8 | 0 | 0 | 0 |
| acceso | 0 | 0 | 10 | 0 | 0 |
| obligación específica | 0 | 0 | 0 | 10 | 0 |
| lenguaje natural | 1 | 3 | 1 | 5 | 0 |
| Total | 15 | 58 | 11 | 16 | 0 |

## Tiempos por etapa

Mediana y percentil 90 de las operaciones ejecutadas. Los tiempos de explicación excluyen las abstenciones previas a generar.

- Revisión (100): 1 ms / 2 ms
- Recuperación (84): 1183 ms / 1311 ms
- Explicación en consultas con resultados aceptados (15): 7511 ms / 8208 ms

## Consultas y evidencia

La etiqueta «sin candidatos» indica que no llegó ningún resultado aceptado ni exploratorio. Consultar las validaciones para distinguir incumplimiento y datos faltantes. Una abstención temática por sí sola no demuestra un defecto.

### 1. Me interesa hacer deporte con los vecinos

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: hacer deporte con los vecinos.

- Augustinians Monastery · unconfirmed · Actividades: Actividades deportivas, Retiros, Campamentos

- ARM Santiago · unconfirmed · Actividades: Ayuda social, Actividades deportivas, Campamentos

- Fundacion Esperanza De Vida · unconfirmed · Actividades: Actividades deportivas

### 2. Me interesa practicar deportes

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: practicar deportes.

- Fundacion Esperanza De Vida · textual_support · Actividades: Actividades deportivas

- Augustinians Monastery · textual_support · Actividades: Actividades deportivas, Retiros, Campamentos

- ARM Santiago · textual_support · Actividades: Ayuda social, Actividades deportivas, Campamentos

Explicación: La ficha declara: «Deportes».

Explicación: La ficha declara: «Actividades deportivas».

Explicación: La ficha declara: «Actividades deportivas».

### 3. Me interesa participar en actividades deportivas

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: participar en actividades deportivas.

- Augustinians Monastery · textual_support · Actividades: Actividades deportivas, Retiros, Campamentos

- Fundacion Esperanza De Vida · textual_support · Actividades: Actividades deportivas

- ARM Santiago · textual_support · Actividades: Ayuda social, Actividades deportivas, Campamentos

Explicación: La ficha declara: «Actividades deportivas».

Explicación: La ficha declara: «Actividades deportivas».

Explicación: La ficha declara: «Actividades deportivas».

### 4. Me interesa jugar voleibol después del culto

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: jugar voleibol después del culto.

- Augustinians Monastery · unconfirmed · Actividades: Actividades deportivas, Retiros, Campamentos

- Parroquia de la Veracruz · unconfirmed · Actividades: Cursos / institutos, Ayuda social, Retiros, Actividades deportivas

- Edificio Corporativo Las Asambleas de Dios - Chile · unconfirmed · Ministerios: Streaming, Deportes, Acción social

### 5. Me interesa salir a caminar con adultos mayores

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: salir a caminar con adultos mayores.

- Iglesia Bíblica Alma · unconfirmed · Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños

- Gratitud nacional · unconfirmed · Grupos: Adultos mayores

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Grupos: Adultos mayores, Adolescentes, Jóvenes

### 6. Me interesa armar un equipo de fútbol femenino

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: armar un equipo de fútbol femenino.

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Ministerios: Música / alabanza, Misiones, Deportes, Oración, Adultos mayores, Formación bíblica

- Iglesia Bíblica Alma · unconfirmed · Ministerios: Jóvenes, Matrimonios, Adultos mayores, Misiones, Acción social, Formación bíblica, Deportes, Oración, Niños, Familias, Evangelismo, Música / alabanza, Ayuda comunitaria, Consejería, Streaming, Estacionamientos, Mujeres

- Fundacion Esperanza De Vida · unconfirmed · Ministerios: Deportes, Jóvenes, Consejería, Familias

### 7. Me interesa organizar una corrida solidaria

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: organizar una corrida solidaria.

- Gratitud nacional · unconfirmed · Actividades: Evangelismo, Voluntariado, Ayuda social

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Edificio Corporativo Las Asambleas de Dios - Chile · unconfirmed · Actividades: Obras Audiovisuales, Actividades deportivas, Ayuda social

### 8. Me interesa participar en retiros junto a otras personas

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: participar en retiros junto a otras personas.

- Primera Iglesia Metodista · textual_support · Actividades: Cursos / institutos, Retiros

- Iglesia Bíblica Alma · textual_support · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Augustinians Monastery · textual_support · Actividades: Actividades deportivas, Retiros, Campamentos

Explicación: La ficha declara: «Retiros».

Explicación: La ficha declara: «Retiros».

Explicación: La ficha declara: «Retiros».

### 9. Me interesa participar en campamentos de invierno

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: participar en campamentos de invierno.

- Augustinians Monastery · unconfirmed · Actividades: Actividades deportivas, Retiros, Campamentos

- Iglesia Bíblica Alma · unconfirmed · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- ARM Santiago · unconfirmed · Actividades: Ayuda social, Actividades deportivas, Campamentos

### 10. Me interesa hacer deporte sin competir

Resultado: clarification.

### 11. Me gustaría cantar en un coro de adultos

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: cantar en un coro de adultos.

- Congregacion Padres Pasionistas · unconfirmed · Estilos musicales: Himnodia Clásica, Góspel

- Edificio Corporativo Las Asambleas de Dios - Chile · unconfirmed · Grupos: Adultos, Jóvenes

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Ministerios: Música / alabanza, Misiones, Deportes, Oración, Adultos mayores, Formación bíblica

### 12. Me gustaría participar en reuniones de alabanza

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: participar en reuniones de alabanza.

- Iglesia Bíblica Alma · textual_support · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Primera Iglesia Metodista Pentecostal de Tiltil · textual_support · Actividades: Campamentos, Evangelismo, Reuniones de Alabanza, Conferencias

- Capilla · textual_support · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

Explicación: La ficha declara: «Reuniones de Alabanza».

Explicación: La ficha declara: «Reuniones de Alabanza».

Explicación: La ficha declara: «Reuniones de Alabanza».

### 13. Me gustaría aprender guitarra desde cero

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: aprender guitarra desde cero.

- Capilla · unconfirmed · Estilos musicales: Himnodia Clásica

- Primera Iglesia Metodista · unconfirmed · Estilos musicales: Góspel, Géneros Urbanos y Alternativos

- Iglesia Bíblica Alma · unconfirmed · Doctrinas y prácticas: Autoridad de las Escrituras, Predicación, Culto contemporáneo, Evangelización, Formación bíblica, Bautismo de creyentes, Misiones

### 14. Me gustaría practicar música coral

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: practicar música coral.

- Iglesia Bíblica Alma · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship

- Capilla · unconfirmed · Estilos musicales: Himnodia Clásica

- Iglesia San Miguel Arcángel · unconfirmed · Estilos musicales: Himnodia Clásica, Música Cristiana Contemporánea (MCC) / Worship

### 15. Me gustaría escuchar himnos tradicionales

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: escuchar himnos tradicionales.

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Estilos musicales: Himnodia Clásica

- Capilla · unconfirmed · Estilos musicales: Himnodia Clásica

- Congregacion Padres Pasionistas · unconfirmed · Estilos musicales: Himnodia Clásica, Góspel

### 16. Me gustaría tocar teclado durante la alabanza

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: tocar teclado durante la alabanza.

- Iglesia San Miguel Arcángel · unconfirmed · Estilos musicales: Himnodia Clásica, Música Cristiana Contemporánea (MCC) / Worship

- Iglesia Bíblica Alma · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship

- Edificio Corporativo Las Asambleas de Dios - Chile · unconfirmed · Estilos musicales: Tradicional / Litúrgica, Himnodia Clásica

### 17. Me gustaría participar en un taller de percusión

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: participar en un taller de percusión.

- Primera Iglesia Metodista Pentecostal de Tiltil · unconfirmed · Estilos musicales: Himnodia Clásica, Tradicional / Litúrgica

- Congregacion Padres Pasionistas · unconfirmed · Estilos musicales: Himnodia Clásica, Góspel

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Estilos musicales: Himnodia Clásica

### 18. Me gustaría aprender dirección coral

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: aprender dirección coral.

- Iglesia Cristiana AR chile · unconfirmed · Doctrinas y prácticas: Formación bíblica, Sacramentos / ordenanzas

- Iglesia Bíblica Alma · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship

- Capilla · unconfirmed · Doctrinas y prácticas: Prácticas carismáticas, Evangelización

### 19. Me gustaría asistir a un concierto de música cristiana

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: asistir a un concierto de música cristiana.

- Iglesia Cristiana AR chile · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship, Géneros Urbanos y Alternativos

- Iglesia Bíblica Alma · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship

- Augustinians Monastery · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship

### 20. Me gustaría integrarme al equipo audiovisual

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: integrarme al equipo audiovisual.

- Congregacion Padres Pasionistas · unconfirmed · Actividades: Obras Audiovisuales

- Intergral Vida · unconfirmed · Ministerios: Jóvenes, Ayuda comunitaria, Adultos mayores, Consejería, Deportes

- Edificio Corporativo Las Asambleas de Dios - Chile · unconfirmed · Actividades: Obras Audiovisuales, Actividades deportivas, Ayuda social

### 21. Me interesa participar en voluntariado

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: participar en voluntariado.

- Iglesia San Miguel Arcángel · textual_support · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Gratitud nacional · textual_support · Actividades: Evangelismo, Voluntariado, Ayuda social

- Capilla · textual_support · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

Explicación: La ficha declara: «Voluntariado».

Explicación: La ficha declara: «Voluntariado».

Explicación: La ficha declara: «Voluntariado».

### 22. Me interesa colaborar con voluntarios del barrio

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: colaborar con voluntarios del barrio.

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Gratitud nacional · unconfirmed · Actividades: Evangelismo, Voluntariado, Ayuda social

### 23. Me interesa ayudar a familias necesitadas

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: ayudar a familias necesitadas.

- Intergral Vida · textual_support · Actividades: Ayuda social

- Iglesia San Miguel Arcángel · textual_support · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Gratitud nacional · textual_support · Actividades: Evangelismo, Voluntariado, Ayuda social

Explicación: La ficha declara: «Ayuda comunitaria».

Explicación: La ficha declara: «Ayuda social».

Explicación: La ficha declara: «Ayuda social».

### 24. Me interesa participar en ayuda social

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: participar en ayuda social.

- Intergral Vida · textual_support · Actividades: Ayuda social

- Iglesia San Miguel Arcángel · textual_support · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Gratitud nacional · textual_support · Actividades: Evangelismo, Voluntariado, Ayuda social

Explicación: La ficha declara: «Ayuda comunitaria».

Explicación: La ficha declara: «Ayuda social».

Explicación: La ficha declara: «Ayuda social».

### 25. Me interesa preparar almuerzos para personas mayores

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: preparar almuerzos para personas mayores.

- Gratitud nacional · unconfirmed · Grupos: Adultos mayores

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Grupos: Adultos mayores, Adolescentes, Jóvenes

- Iglesia Bíblica Alma · unconfirmed · Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños

### 26. Me interesa repartir ropa de abrigo

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: repartir ropa de abrigo.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- ARM Santiago · unconfirmed · Ministerios: Ayuda comunitaria, Jóvenes

- Iglesia Metodista Pentecostal Clase Belen · unconfirmed · Denominación: Metodista Pentecostal

### 27. Me interesa acompañar a personas hospitalizadas

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: acompañar a personas hospitalizadas.

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Grupos: Adultos mayores, Adolescentes, Jóvenes

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Iglesia Bíblica Alma · unconfirmed · Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños

### 28. Me interesa colaborar en una despensa comunitaria

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: colaborar en una despensa comunitaria.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Iglesia Bíblica Alma · unconfirmed · Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños

- ARM Santiago · unconfirmed · Ministerios: Ayuda comunitaria, Jóvenes

### 29. Me interesa ayudar con trámites a migrantes

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: ayudar con trámites a migrantes.

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Intergral Vida · unconfirmed · Actividades: Ayuda social

- Gratitud nacional · unconfirmed · Actividades: Evangelismo, Voluntariado, Ayuda social

### 30. Me interesa apoyar a cuidadores de enfermos

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: apoyar a cuidadores de enfermos.

- Iglesia Bíblica Alma · unconfirmed · Vida en comunidad: Vamos a Hogares de Adultos mayores y de Niños

- Gratitud nacional · unconfirmed · Actividades: Evangelismo, Voluntariado, Ayuda social

- Intergral Vida · unconfirmed · Actividades: Ayuda social

### 31. Quisiera conocer cursos bíblicos de iniciación

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: cursos bíblicos de iniciación.

- Iglesia Bíblica Alma · unconfirmed · Doctrinas y prácticas: Autoridad de las Escrituras, Predicación, Culto contemporáneo, Evangelización, Formación bíblica, Bautismo de creyentes, Misiones

- Primera Iglesia Metodista · unconfirmed · Actividades: Cursos / institutos, Retiros

- Iglesia Presbiteriana Fundamentalista Bíblica, Grupo Lo Hermida · unconfirmed · Denominación: Presbiteriana

### 32. Quisiera conocer cursos junto a otras personas

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: cursos junto a otras personas.

- Primera Iglesia Metodista · textual_support · Actividades: Cursos / institutos, Retiros

- Iglesia Cristiana AR chile · textual_support · Actividades: Cursos / institutos, Conferencias

- Iglesia Bíblica Alma · textual_support · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

Explicación: La ficha declara: «Cursos / institutos».

Explicación: La ficha declara: «Cursos / institutos».

Explicación: La ficha declara: «Cursos / institutos».

### 33. Quisiera conocer talleres de lectura para niños

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: talleres de lectura para niños.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Iglesia Bíblica Alma · unconfirmed · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Actividades: Reuniones de Alabanza, Evangelismo, Confraternidades, Cursos / institutos

### 34. Quisiera conocer conferencias sobre historia cristiana

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: conferencias sobre historia cristiana.

- Iglesia Cristiana AR chile · unconfirmed · Actividades: Cursos / institutos, Conferencias

- Iglesia Bíblica Alma · unconfirmed · Características: Predicas enfocadas en la practicalidad en nuestro camino con cristo en la vida cotidiana, Se enfoca en la comodidad de las visitas

- Congregacion Padres Pasionistas · unconfirmed · Doctrinas y prácticas: Santa Cena, Formación bíblica, Culto contemporáneo, Predicación, Misiones

### 35. Quisiera conocer un instituto bíblico nocturno

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: un instituto bíblico nocturno.

- Iglesia Bíblica Alma · unconfirmed · Doctrinas y prácticas: Autoridad de las Escrituras, Predicación, Culto contemporáneo, Evangelización, Formación bíblica, Bautismo de creyentes, Misiones

- Iglesia Presbiteriana Fundamentalista Bíblica, Grupo Lo Hermida · unconfirmed · Denominación: Presbiteriana

- IGLESIA PENTECOSTAL CENTRO MISIONERO CRISTIANO · unconfirmed · Denominación: Pentecostal

### 36. Quisiera conocer grupos de estudio de la Biblia

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: grupos de estudio de la Biblia.

- Iglesia Bíblica Alma · unconfirmed · Grupos: Niños, Jóvenes, Adultos mayores, Adolescentes, Adultos, Familias intergeneracionales

- Iglesia Presbiteriana Fundamentalista Bíblica, Grupo Lo Hermida · unconfirmed · Denominación: Presbiteriana

- Intergral Vida · unconfirmed · Grupos: Adolescentes, Jóvenes, Adultos mayores

### 37. Quisiera conocer clases de griego bíblico

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: clases de griego bíblico.

- Iglesia Bíblica Alma · unconfirmed · Características: Predicas enfocadas en la practicalidad en nuestro camino con cristo en la vida cotidiana, Se enfoca en la comodidad de las visitas

- Iglesia Metodista Pentecostal Clase Belen · unconfirmed · Denominación: Metodista Pentecostal

- Iglesia Presbiteriana Fundamentalista Bíblica, Grupo Lo Hermida · unconfirmed · Denominación: Presbiteriana

### 38. Quisiera conocer capacitaciones para líderes juveniles

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: capacitaciones para líderes juveniles.

- ARM Santiago · unconfirmed · Grupos: Adolescentes, Jóvenes

- Primera Iglesia Metodista Pentecostal de Tiltil · unconfirmed · Grupos: Adolescentes, Jóvenes

- Intergral Vida · unconfirmed · Grupos: Adolescentes, Jóvenes, Adultos mayores

### 39. Quisiera conocer encuentros de formación para matrimonios

Resultado: con apoyo.

Condiciones revisadas: ninguna. Interés: encuentros de formación para matrimonios.

- Parroquia de la Veracruz · textual_support · Ministerios: Jóvenes, Ayuda comunitaria, Matrimonios, Formación bíblica, Evangelismo

- Iglesia Bíblica Alma · textual_support · Ministerios: Jóvenes, Matrimonios, Adultos mayores, Misiones, Acción social, Formación bíblica, Deportes, Oración, Niños, Familias, Evangelismo, Música / alabanza, Ayuda comunitaria, Consejería, Streaming, Estacionamientos, Mujeres

- Primera Iglesia Metodista · unconfirmed · Ministerios: Misiones, Jóvenes, Oración, Formación bíblica

### 40. Quisiera conocer actividades de alfabetización digital

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: actividades de alfabetización digital.

- Iglesia Bíblica Alma · unconfirmed · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

### 41. Busco iglesia en La Florida; me interesa hacer deportes junto a otras personas

Resultado: con apoyo.

Condiciones revisadas: Busco iglesia en La Florida. Interés: hacer deportes junto a otras personas.

- Iglesia Bíblica Alma · textual_support · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- IGLESIA CRISTIANA PENTECOSTAL DE CHILE · unconfirmed · Denominación: Pentecostal

- Décima Iglesia Presbiteriana La Paz de Cristo · unconfirmed · Denominación: Presbiteriana

Explicación: La ficha declara: «Deportes».

### 42. Busco iglesia en Macul; me interesa participar en campamentos

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Macul. Interés: participar en campamentos.

- Iglesia Evangelica · unconfirmed · Rama cristiana: Evangélica

### 43. Busco iglesia en Providencia; me interesa cantar en un coro juvenil

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Providencia. Interés: cantar en un coro juvenil.

- Augustinians Monastery · unconfirmed · Grupos: Adolescentes, Jóvenes, Adultos

### 44. Busco iglesia en Puente Alto; me interesa apoyar a familias necesitadas

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Puente Alto. Interés: apoyar a familias necesitadas.

- Iglesia adventista poder de la oración · unconfirmed · Denominación: Adventista

- IGLESIA EVANGELICA ASAMBLEA DE DIOS · unconfirmed · Denominación: Asambleas de Dios

- IGLESIA BAUTISTA DE AV GABRIELA · unconfirmed · Denominación: Bautista

### 45. Busco iglesia en Santiago; me interesa participar en conferencias

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Santiago. Interés: participar en conferencias.

- Church of the Blessed Sacrament · unconfirmed · Actividades: Eventos familiares, Confraternidades, Retiros, Evangelismo

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Primera Iglesia Metodista · unconfirmed · Actividades: Cursos / institutos, Retiros

### 46. Busco iglesia en Maipú; me interesa ayudar en eventos familiares

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Maipú. Interés: ayudar en eventos familiares.

- Iglesia Evangélica Pentecostal Resplandor de Gloria · unconfirmed · Denominación: Pentecostal

- Iglesia asamblea de Dios pentecostal · unconfirmed · Denominación: Asambleas de Dios

- Iglesia pentecostal evangelica misionera maipu · unconfirmed · Denominación: Pentecostal

### 47. Busco iglesia en Cerrillos; me interesa integrarme a un grupo de oración

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Cerrillos. Interés: integrarme a un grupo de oración.

- Iglesia Pentecostal Nueva Vida En Cristo · unconfirmed · Denominación: Pentecostal

### 48. Busco iglesia en Ñuñoa; me interesa participar en retiros de silencio

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Ñuñoa. Interés: participar en retiros de silencio.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- ARM Santiago · unconfirmed · Actividades: Ayuda social, Actividades deportivas, Campamentos

- Congregacion Padres Pasionistas · unconfirmed · Doctrinas y prácticas: Santa Cena, Formación bíblica, Culto contemporáneo, Predicación, Misiones

### 49. Busco iglesia en La Reina; me interesa acompañar a jóvenes del barrio

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en La Reina. Interés: acompañar a jóvenes del barrio.

- Parroquia San Juan Bautista · unconfirmed · Denominación: Bautista

- Iglesia Bautista Betania · unconfirmed · Denominación: Bautista

- Iglesia El Camino Asambleas de Dios · unconfirmed · Denominación: Por confirmar

### 50. Busco iglesia en San Miguel; me interesa servir en visitas domiciliarias

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en San Miguel. Interés: servir en visitas domiciliarias.

- Local San Francisco IEP Sargento Aldea · unconfirmed · Denominación: Por confirmar

- Ministerio Puertas de Adoracion MIDAP · unconfirmed · Denominación: Por confirmar

- Iglesia Evangelica Bautista · unconfirmed · Denominación: Bautista

### 51. Busco iglesia bautista; me gustaría participar en bautismos

Resultado: con apoyo.

Condiciones revisadas: Busco iglesia bautista. Interés: participar en bautismos.

- Iglesia Bíblica Alma · textual_support · Doctrinas y prácticas: Autoridad de las Escrituras, Predicación, Culto contemporáneo, Evangelización, Formación bíblica, Bautismo de creyentes, Misiones

- REY DE PAZ IGLESIA BAUTISTA · unconfirmed · Denominación: Bautista

- Iglesia Bautista La Castrina · unconfirmed · Denominación: Bautista

Explicación: La ficha declara: «Bautismo de creyentes».

### 52. Busco iglesia luterana; me gustaría conocer su historia local

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia luterana. Interés: conocer su historia local.

- Iglesia Evangelica Luterana En Chile/Congregacion · unconfirmed · Denominación: Luterana

- Iglesia Cristiana Luterana · unconfirmed · Denominación: Luterana

### 53. Busco iglesia anglicana; me gustaría cantar himnos con otras personas

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia anglicana. Interés: cantar himnos con otras personas.

- Iglesia Cristiana AR chile · unconfirmed · Grupos: Familias intergeneracionales, Jóvenes

### 54. Busco iglesia metodista; me gustaría ayudar en voluntariado

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia metodista. Interés: ayudar en voluntariado.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Primera Iglesia Metodista · unconfirmed · Actividades: Cursos / institutos, Retiros

- Congregacion Padres Pasionistas · unconfirmed · Actividades: Obras Audiovisuales

### 55. Busco iglesia presbiteriana; me gustaría participar en estudios bíblicos

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia presbiteriana. Interés: participar en estudios bíblicos.

- Iglesia Presbiteriana Fundamentalista Bíblica, Grupo Lo Hermida · unconfirmed · Denominación: Presbiteriana

- Iglesia Presbiteriana Nacional Fundamentalista Eben-Ezer · unconfirmed · Denominación: Presbiteriana

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

### 56. Busco iglesia adventista; me gustaría asistir a un campamento familiar

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia adventista. Interés: asistir a un campamento familiar.

- Iglesia Adventista del Séptimo Día - COLÓN ORIENTE · unconfirmed · Denominación: Adventista

- Corp Iglesia de los Adventistas del Septimo Dia · unconfirmed · Denominación: Adventista

- Iglesia Adventista El Castillo · unconfirmed · Denominación: Adventista

### 57. Busco iglesia bautista; me gustaría colaborar en evangelismo

Resultado: con apoyo.

Condiciones revisadas: Busco iglesia bautista. Interés: colaborar en evangelismo.

- Iglesia Bíblica Alma · textual_support · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Hnas Terciarias Misioneras Franciscanas · textual_support · Actividades: Reuniones de Alabanza, Evangelismo, Confraternidades, Cursos / institutos

- Iglesia Evangelica Bautista · unconfirmed · Denominación: Bautista

Explicación: La ficha declara: «Evangelismo».

Explicación: La ficha declara: «Evangelismo».

### 58. Busco iglesia luterana; me gustaría aprender sobre la Reforma

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia luterana. Interés: aprender sobre la Reforma.

- Iglesia Cristiana Luterana · unconfirmed · Denominación: Luterana

- Iglesia Evangelica Luterana En Chile/Congregacion · unconfirmed · Denominación: Luterana

### 59. Busco iglesia anglicana; me gustaría escuchar música de órgano

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia anglicana. Interés: escuchar música de órgano.

- Iglesia Cristiana AR chile · unconfirmed · Estilos musicales: Música Cristiana Contemporánea (MCC) / Worship, Géneros Urbanos y Alternativos

### 60. Busco iglesia metodista; me gustaría visitar encuentros juveniles

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia metodista. Interés: visitar encuentros juveniles.

- Congregacion Padres Pasionistas · unconfirmed · Grupos: Jóvenes

- Primera Iglesia Metodista · unconfirmed · Grupos: Adolescentes, Jóvenes, Familias intergeneracionales

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

### 61. Busco iglesia en Macul o Santiago; me interesa la ayuda social

Resultado: con apoyo.

Condiciones revisadas: Busco iglesia en Macul o Santiago. Interés: la ayuda social.

- Intergral Vida · textual_support · Actividades: Ayuda social

- Iglesia San Miguel Arcángel · textual_support · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Parroquia de la Veracruz · textual_support · Actividades: Cursos / institutos, Ayuda social, Retiros, Actividades deportivas

Explicación: La ficha declara: «Ayuda comunitaria».

Explicación: La ficha declara: «Ayuda social».

Explicación: La ficha declara: «Ayuda comunitaria».

### 62. Busco iglesia en Providencia o La Reina; me interesa el voluntariado

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Providencia o La Reina. Interés: el voluntariado.

- Augustinians Monastery · unconfirmed · Actividades: Actividades deportivas, Retiros, Campamentos

- Parroquia San Juan Bautista · unconfirmed · Denominación: Bautista

- Parroquia de la Natividad del Señor · unconfirmed · Denominación: Por confirmar

### 63. Busco iglesia en Cerrillos o Maipú; me interesa participar en deportes

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Cerrillos o Maipú. Interés: participar en deportes.

- Iglesia Metodista Pentecostal de Chile El Carmen · unconfirmed · Denominación: Metodista Pentecostal

- Iglesia asamblea de Dios pentecostal · unconfirmed · Denominación: Asambleas de Dios

- Iglesia Evangélica Pentecostal Resplandor de Gloria · unconfirmed · Denominación: Pentecostal

### 64. Busco iglesia en San Miguel o Ñuñoa; me interesa la música de cámara

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en San Miguel o Ñuñoa. Interés: la música de cámara.

- Capilla · unconfirmed · Estilos musicales: Himnodia Clásica

- Congregacion Padres Pasionistas · unconfirmed · Estilos musicales: Himnodia Clásica, Góspel

- ARM Santiago · unconfirmed · Estilos musicales: Himnodia Clásica, Góspel

### 65. Busco iglesia en La Florida o Puente Alto; me interesa conocer testimonios de fundación

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en La Florida o Puente Alto. Interés: conocer testimonios de fundación.

- Iglesia Bíblica Alma · unconfirmed · Actividades: Reuniones de Alabanza, Retiros, Voluntariado, Cursos / institutos, Eventos familiares, Bautismos, Campamentos, Evangelismo, Ayuda social, Actividades deportivas, Obras Audiovisuales

- Local Guillermo El Conquistador IEP La Florida · unconfirmed · Denominación: Por confirmar

- IGLESIA CRISTIANA PENTECOSTAL DE CHILE · unconfirmed · Denominación: Pentecostal

### 66. Busco iglesia en Maipú o Santiago; me interesa participar en eventos familiares

Resultado: con apoyo.

Condiciones revisadas: Busco iglesia en Maipú o Santiago. Interés: participar en eventos familiares.

- Church of the Blessed Sacrament · textual_support · Actividades: Eventos familiares, Confraternidades, Retiros, Evangelismo

- Iglesia San Miguel Arcángel · textual_support · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Primera Iglesia Metodista · unconfirmed · Grupos: Adolescentes, Jóvenes, Familias intergeneracionales

Explicación: La ficha declara: «Eventos familiares».

Explicación: La ficha declara: «Eventos familiares».

### 67. Busco iglesia en Ñuñoa o La Florida; me interesa colaborar con jóvenes migrantes

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Ñuñoa o La Florida. Interés: colaborar con jóvenes migrantes.

- Congregacion Padres Pasionistas · unconfirmed · Grupos: Jóvenes

- Hnas Terciarias Misioneras Franciscanas · unconfirmed · Grupos: Adultos mayores, Adolescentes, Jóvenes

- ARM Santiago · unconfirmed · Grupos: Adolescentes, Jóvenes

### 68. Busco iglesia en La Reina o Macul; me interesa la oración en grupo

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en La Reina o Macul. Interés: la oración en grupo.

- Iglesia Evangelica · unconfirmed · Rama cristiana: Evangélica

- Iglesia Bautista Betania · unconfirmed · Denominación: Bautista

- Parroquia de la Natividad del Señor · unconfirmed · Denominación: Por confirmar

### 69. Busco iglesia en Santiago o Providencia; me interesa participar en conferencias

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Santiago o Providencia. Interés: participar en conferencias.

- Church of the Blessed Sacrament · unconfirmed · Actividades: Eventos familiares, Confraternidades, Retiros, Evangelismo

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Primera Iglesia Metodista · unconfirmed · Actividades: Cursos / institutos, Retiros

### 70. Busco iglesia en Puente Alto o San Miguel; me interesa hacer caminatas en familia

Resultado: solo exploratorios.

Condiciones revisadas: Busco iglesia en Puente Alto o San Miguel. Interés: hacer caminatas en familia.

- Iglesia adventista poder de la oración · unconfirmed · Denominación: Adventista

- Iglesia Evangelica · unconfirmed · Denominación: Por confirmar

- IGLESIA BAUTISTA DE AV GABRIELA · unconfirmed · Denominación: Bautista

### 71. Necesito iglesia con ascensor; me interesa participar en reuniones de alabanza

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con ascensor. Interés: participar en reuniones de alabanza.

### 72. Necesito iglesia con rampa; me interesa asistir a retiros

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con rampa. Interés: asistir a retiros.

### 73. Necesito iglesia con baño accesible; me interesa participar en voluntariado

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con baño accesible. Interés: participar en voluntariado.

### 74. Necesito iglesia con ascensor; me interesa conocer sus actividades deportivas

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con ascensor. Interés: conocer sus actividades deportivas.

### 75. Necesito iglesia con rampa; me interesa asistir a talleres de música

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con rampa. Interés: asistir a talleres de música.

### 76. Necesito iglesia con baño accesible; me interesa participar en campamentos

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con baño accesible. Interés: participar en campamentos.

### 77. Necesito iglesia con ascensor; me interesa escuchar conferencias

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con ascensor. Interés: escuchar conferencias.

### 78. Necesito iglesia con rampa; me interesa asistir a eventos familiares

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con rampa. Interés: asistir a eventos familiares.

### 79. Necesito iglesia con ascensor; me interesa colaborar con el coro

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con ascensor. Interés: colaborar con el coro.

### 80. Necesito iglesia con rampa; me interesa participar en cursos

Resultado: sin candidatos.

Condiciones revisadas: Necesito iglesia con rampa. Interés: participar en cursos.

### 81. Necesito una iglesia con transporte nocturno adaptado desde mi domicilio

Resultado: clarification.

### 82. Necesito una iglesia con intérprete de quechua todos los domingos

Resultado: clarification.

### 83. Necesito una iglesia con guardería abierta después de medianoche

Resultado: clarification.

### 84. Necesito una iglesia con enfermería pediátrica permanente

Resultado: clarification.

### 85. Necesito una iglesia con acompañamiento jurídico gratuito los martes

Resultado: clarification.

### 86. Necesito una iglesia con préstamo de sillas anfibias

Resultado: clarification.

### 87. Necesito una iglesia con estacionamiento para bicicletas de carga

Resultado: clarification.

### 88. Necesito una iglesia con menú certificado para celíacos en los retiros

Resultado: clarification.

### 89. Necesito una iglesia con traducción simultánea al coreano

Resultado: clarification.

### 90. Necesito una iglesia con biblioteca braille con préstamo a domicilio

Resultado: clarification.

### 91. ¿Dónde podría ir a cantar en familia cerca de Macul?

Resultado: clarification.

### 92. ¿Hay alguna iglesia bautista ubicada en La Reina?

Resultado: con apoyo.

Condiciones revisadas: Busco una iglesia bautista en La Reina?. Interés: ninguno.

- Iglesia Bautista Betania · satisfied · Denominación: Bautista

- Iglesia Bautista Trinidad · satisfied · Denominación: Bautista

- Parroquia San Juan Bautista · satisfied · Denominación: Bautista

Explicación: La ficha declara: «Bautista».

Explicación: La ficha declara: «Bautista».

Explicación: La ficha declara: «Bautista».

### 93. Quiero una comunidad donde pueda conocer gente mientras hago deportes

Resultado: clarification.

### 94. Me atrae la idea de servir en una olla común

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: la idea de servir en una olla común.

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

- Iglesia Bíblica Alma · unconfirmed · Características: Predicas enfocadas en la practicalidad en nuestro camino con cristo en la vida cotidiana, Se enfoca en la comodidad de las visitas

- Congregacion Padres Pasionistas · unconfirmed · Doctrinas y prácticas: Santa Cena, Formación bíblica, Culto contemporáneo, Predicación, Misiones

### 95. En Ñuñoa quisiera aprender más sobre la Biblia

Resultado: clarification.

### 96. Me interesa la oración, pero necesito acceso sin escalones

Resultado: clarification.

### 97. Busco iglesia sin retiros; me interesa el voluntariado

Resultado: sin candidatos.

Condiciones revisadas: Busco iglesia sin retiros. Interés: el voluntariado.

### 98. Me gustaría descubrir cómo comenzó la iglesia en su barrio

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: descubrir cómo comenzó la iglesia en su barrio.

- Parroquia de la Veracruz · unconfirmed · Sobre la iglesia: Built in 1857, this small Catholic church with neoclassical architecture holds regular mass.

- Iglesia San Miguel Arcángel · unconfirmed · Ministerios: Familias, Acción social, Jóvenes, Oración, Streaming

- Capilla · unconfirmed · Denominación: Metodista

### 99. Me interesa cantar y me gustaría ayudar a familias necesitadas

Resultado: solo exploratorios.

Condiciones revisadas: ninguna. Interés: cantar; ayudar a familias necesitadas.

- Iglesia San Miguel Arcángel · unconfirmed · Actividades: Voluntariado, Ayuda social, Eventos familiares, Obras Audiovisuales, Confraternidades

- Gratitud nacional · unconfirmed · Actividades: Evangelismo, Voluntariado, Ayuda social

- Capilla · unconfirmed · Actividades: Voluntariado, Eventos familiares, Reuniones de Alabanza

### 100. Necesito una iglesia en Macul y fuera de Macul

Resultado: clarification.
