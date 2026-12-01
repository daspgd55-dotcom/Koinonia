# Evaluación manual de utilidad del laboratorio

## Inicio local

Necesitas `Backend/.env` con MONGO_URI apuntando a `koinonia_synthetic_test_v2_local`, el corpus aprobado `outputs/search-sample-v2/active-vectors.json` y los modelos instalados EmbeddingGemma y LFM3 1.7B. No pegues credenciales en evaluaciones.

Si Ollama ya escucha en 11436, úsalo. Si no, abre una PowerShell y ejecuta:

```powershell
$env:OLLAMA_HOST='127.0.0.1:11436'
$env:OLLAMA_NO_CLOUD='true'
$env:CUDA_VISIBLE_DEVICES='-1'
$env:OLLAMA_GO_TEMPLATE='false'
ollama serve
```

En otra PowerShell:

```powershell
cd C:\Users\david\Documents\python\Koinonia
.\Backend\scripts\start-search-lab-v2.ps1 -WithLlm -PublicDns
```

Abre tú mismo **http://127.0.0.1:4601**. El asistente no necesita usar navegador.

El lanzador consulta los modelos locales; no los descarga. Verifica el digest de embeddings contra el corpus aprobado y configura solo variables de esa PowerShell. `-PublicDns` cambia el resolvedor únicamente del proceso Node. No modifica DNS de Windows ni `.env`. Si usas otro puerto: añade `-OllamaPort 11435` o el correspondiente. Sin `-WithLlm`, puedes revisar el flujo por reglas, con LLM desactivado.

Si un servidor anterior ocupa 4601, ciérralo con Ctrl+C en su ventana antes de iniciar este. Reinicia después de cambios de código: las versiones se registran al arrancar. Detén al terminar con Ctrl+C; cierra las ventanas para descartar sus variables. No se activan funciones públicas.

## Sesión de 6–8 consultas

Escribe tus consultas antes de mirar resultados y usa necesidades genuinas, evitando datos personales. Incluye una condición imprescindible, una preferencia, una alternativa de comuna y una consulta que sospeches que no tenga suficiente información. No adaptes todas las frases a los ejemplos del laboratorio.

1. Pulsa **Revisar interpretación**. Compara las condiciones e intereses con lo que querías decir.
2. Si hay una propuesta LLM, revísala antes de **Usar propuesta en los campos**. Si algo cambió de significado, corrígelo.
3. Pulsa **Actualizar interpretación** y luego **Confirmar y consultar muestra**.
4. Valora la interpretación y los resultados. Usa **Útil**, **Relacionado, pero insuficiente** o **No responde**. Si no puedes juzgar, deja la valoración vacía y escribe por qué.
5. En el comentario, usa esta pauta breve:

```text
Interpretación: ¿conservó todo lo obligatorio? ¿Qué corregí?
Resultado: ¿consideraría esta iglesia? ¿Por qué?
Explicación: ¿la cita explica su relación con lo que busco?
Falta: ¿qué información necesito para decidir?
Espera: ¿el tiempo me pareció aceptable?
```

Ejemplo de valoración, no respuesta esperada: «La cita dice Actividades deportivas, pero necesito saber qué deportes y para qué edades». Una cita literal puede ser insuficiente; no califiques la iglesia ni presupongas que un dato ausente equivale a un servicio inexistente.

Si la consulta queda bloqueada antes de buscar, anota aparte la consulta, el aviso y lo que intentabas expresar: el formulario actual de valoración aparece después de consultar, no registra automáticamente esos intentos.

## Exportar y conservar

Pulsa **Exportar evaluaciones (JSON)** antes de terminar. Solo se exportan entradas con valoración o comentario, no todas las consultas. **Importar evaluaciones (JSON)** permite reunir archivos; las claves existentes se conservan sin sobrescribir. Las evaluaciones se guardan localmente en ese navegador/origen; exporta antes de borrar datos del navegador o cambiar de puerto.

Cada registro nuevo conserva:

- Consulta original, grupo mostrado y resultado completo.
- Interpretación inicial, historial de correcciones que llegaron a validarse y campos finales enviados. No registra cada pulsación ni ediciones inválidas intermedias.
- Propuesta LLM y aceptación explícita, si existieron; la corrección final se conserva por separado.
- Citas RAG y procedencia disponibles, versiones/digests de modelos y hashes de código del servidor/interfaz. Si LLM no se ejecutó o falló antes de identificarlo, no se inventan metadatos faltantes.
- Una copia independiente de los datos: nuevas consultas no mutan evaluaciones anteriores.

Los registros antiguos siguen siendo compatibles y no reciben retrospectivamente la versión actual. La muestra contiene fichas de prueba; esta sesión evalúa utilidad del buscador, no certifica información institucional.

## Verificación realizada el 29/11/2026

- `node --test Backend/test/search-manual-feedback.test.js Backend/test/semantic-v2.test.js`: 9/9. Cubre copia independiente, ida/vuelta exportar/importar, lector diagnóstico, consulta original, correcciones, versiones, RAG y contratos HTTP simulados.
- `node Backend/scripts/check-search-feedback.cjs`: comprobaciones de compatibilidad y conservación previas.
- Sintaxis JavaScript de `lab.js` y análisis sintáctico PowerShell del lanzador.
- No se abrió navegador, no se inició el servidor real para esta verificación, no se consultó MongoDB/Ollama ni se cambió el recomendador. La interacción visual del nuevo registro no se verificó en navegador.
