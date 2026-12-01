const $ = (id) => document.getElementById(id),
  names = {
    'christianIdentity.denomination': 'Denominación',
    'community.activities': 'Actividades',
    'community.ministries': 'Ministerios',
    'community.targetGroups': 'Grupos',
    'doctrine.characteristics': 'Doctrina',
    'location.commune': 'Comuna',
    'location.accessibilityDetails.ramp': 'Rampa',
    'location.accessibilityDetails.accessibleRestroom': 'Baño accesible',
    'location.accessibilityDetails.elevator': 'Ascensor',
    'location.accessibilityDetails.signLanguage': 'Lengua de señas',
  },
  states = {
    satisfied: 'Requisitos confirmados en la ficha',
    not_satisfied: 'No cumple algún requisito',
    unknown: 'Información insuficiente',
    needs_clarification: 'Requiere aclaración',
    not_required: 'Candidato temático; pertinencia por revisar',
    ineligible: 'Fuera de descubrimiento',
  };
let sampleInfo = null,
  busy = false,
  interpretationAudit = null,
  initialReview = null,
  reviewHistory = [];
function setBusy(value) {
  busy = value;
  retryButton.disabled = value;
  if (value) retryButton.hidden = true;
  for (const id of ['submit', 'validate-review', 'query', 'required-text', 'interest-text'])
    $(id).disabled = value;
  $('confirm-search').disabled = value || !validatedReview;
  document
    .querySelectorAll('[data-example],.example-query,#apply-llm-proposal')
    .forEach((b) => (b.disabled = value));
  $('search').setAttribute('aria-busy', String(value));
  $('review').setAttribute('aria-busy', String(value));
}
const retryButton = document.createElement('button');
retryButton.type = 'button';
retryButton.textContent = 'Reintentar consulta';
retryButton.hidden = true;
$('error').after(retryButton);
retryButton.addEventListener('click', () => {
  if (validatedReview && !busy) $('confirm-search').click();
});
function showError(message) {
  retryButton.hidden = !validatedReview;
  $('error').textContent = message;
  $('error').hidden = false;
  $('error').focus();
}

const statusReady = fetch('/status')
  .then((r) => {
    if (!r.ok) throw Error();
    return r.json();
  })
  .then((s) => {
    sampleInfo = s;
    if (s.llm?.enabled)
      $('hint').textContent =
        'Revisa primero la lectura por reglas. Puedes pedir una segunda interpretación al modelo.';
    document.querySelector('.intro .note').textContent =
      s.note ||
      'Muestra activa: ' +
        s.sampleChurches +
        ' iglesias · ' +
        s.sampleFragments +
        ' fragmentos. Datos que pueden ser de prueba. Solo las consultas que evalúes se guardan en este navegador; no se envían al servidor.';
  })
  .catch(() => {
    document.querySelector('.intro .note').textContent =
      'No se pudo confirmar la muestra activa. Recarga antes de consultar.';
  });
function node(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function list(id, items, empty) {
  $(id).replaceChildren(...(items.length ? items : [empty]).map((t) => node('li', t)));
}
function criterion(r) {
  return (
    (r.polarity === 'exclude' ? 'Sin ' : 'Con ') +
    (names[r.field] || r.field) +
    ': ' +
    (Array.isArray(r.value) ? r.value.join(' o ') : r.value === 'yes' ? 'sí' : r.value)
  );
}
const feedbackKey = 'koinonia-search-lab-feedback-v1',
  feedback = new Map();
let runId = '',
  currentMode = 'full',
  storageError = '';
try {
  const saved = JSON.parse(localStorage.getItem(feedbackKey) || '[]');
  if (!Array.isArray(saved) || saved.length > 500) throw Error();
  for (const row of saved) {
    if (typeof row.key !== 'string' || row.schemaVersion !== 1) throw Error();
    feedback.set(row.key, row);
  }
} catch {
  storageError =
    'No se pudieron recuperar las evaluaciones guardadas. Las nuevas se conservarán en memoria; exporta antes de cerrar.';
}
const reviewPanel = node('section', '', 'panel'),
  reviewStatus = node('p', '', 'note'),
  reviewError = node('p', '', 'warning'),
  exportButton = node('button', 'Exportar evaluaciones (JSON)'),
  clearButton = node('button', 'Borrar evaluaciones locales');
reviewError.setAttribute('role', 'status');
reviewStatus.setAttribute('aria-live', 'polite');
reviewPanel.append(
  node('h2', 'Tu evaluación del buscador'),
  node(
    'p',
    'Marca la utilidad del resultado para tu consulta, no la calidad de la iglesia. Evalúa cada método por separado. Tus valoraciones y comentarios se guardan solo en este navegador; puedes descargarlos o borrarlos. Evita incluir datos personales.',
    'note',
  ),
  reviewStatus,
  reviewError,
  exportButton,
  clearButton,
);
$('results').after(reviewPanel);
function updateFeedbackStatus() {
  const rated = [...feedback.values()].filter((r) => r.rating).length;
  reviewStatus.textContent =
    rated + ' valoraciones · ' + feedback.size + ' registros con valoración o comentario.';
  reviewError.textContent = storageError;
  reviewError.hidden = !storageError;
  exportButton.disabled = !feedback.size;
  clearButton.disabled = !feedback.size;
}
function persistFeedback() {
  if (!storageError)
    try {
      localStorage.setItem(feedbackKey, JSON.stringify([...feedback.values()]));
    } catch {
      storageError =
        'El navegador no pudo guardar los cambios. Permanecen en memoria: expórtalos antes de cerrar.';
    }
  updateFeedbackStatus();
}
exportButton.addEventListener('click', () => {
  const url = URL.createObjectURL(
      new Blob([LabFeedback.serialize(feedback.values())], { type: 'application/json' }),
    ),
    link = document.createElement('a');
  link.href = url;
  link.download =
    'koinonia-evaluaciones-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const importLabel = node('label', 'Importar evaluaciones (JSON)'),
  importInput = document.createElement('input'),
  importStatus = node('p', '', 'note');
importInput.type = 'file';
importInput.accept = '.json,application/json';
importInput.id = 'import-feedback';
importLabel.htmlFor = importInput.id;
importStatus.setAttribute('role', 'status');
importStatus.tabIndex = -1;
reviewPanel.append(importLabel, importInput, importStatus);
importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  if (!file) return;
  importInput.disabled = true;
  try {
    if (file.size > LabFeedback.maxBytes) throw Error('El archivo supera 10 MB.');
    const rows = LabFeedback.parse(await file.text()),
      { merged, added, skipped } = LabFeedback.merge(feedback, rows);
    feedback.clear();
    for (const [key, row] of merged) feedback.set(key, row);
    persistFeedback();
    importStatus.textContent =
      added +
      ' evaluaciones importadas · ' +
      skipped +
      ' claves existentes conservadas sin sobrescribir. Los archivos antiguos mantienen sus datos originales; no se les atribuye la versión actual.';
  } catch (error) {
    importStatus.textContent = error.message;
  } finally {
    importInput.disabled = false;
    importInput.value = '';
    importStatus.focus();
  }
});
clearButton.addEventListener('click', () => {
  if (
    !confirm(
      '¿Borrar las evaluaciones de este navegador? Los archivos que ya exportaste no se borrarán.',
    )
  )
    return;
  try {
    localStorage.removeItem(feedbackKey);
    feedback.clear();
    storageError = '';
    updateFeedbackStatus();
    if (responseData)
      showVariant(responseData.variants?.find((v) => v.mode === method.value) || responseData);
  } catch {
    storageError =
      'No se pudo borrar el almacenamiento del navegador. Exporta tus evaluaciones antes de cerrar.';
    updateFeedbackStatus();
  }
});
function reviewControl(row, group) {
  const mode = currentMode,
    key = JSON.stringify([runId, mode, row?.churchId || 'query', row?.field || '']),
    existing = feedback.get(key),
    box = document.createElement('fieldset'),
    legend = node(
      'legend',
      row ? '¿Te ayuda este resultado?' : '¿La interpretación te ayuda a continuar?',
    );
  box.append(legend);
  const select = document.createElement('select'),
    uid = 'review-' + crypto.randomUUID(),
    label = node('label', 'Valoración');
  label.htmlFor = uid;
  select.id = uid;
  for (const [value, text] of [
    ['', 'Sin evaluar'],
    ['useful', 'Útil'],
    ['insufficient', 'Relacionado, pero insuficiente'],
    ['irrelevant', 'No responde'],
  ]) {
    const option = node('option', text);
    option.value = value;
    select.append(option);
  }
  select.value = existing?.rating || '';
  const comment = document.createElement('textarea'),
    commentLabel = node('label', 'Comentario opcional');
  comment.id = uid + '-comment';
  commentLabel.htmlFor = comment.id;
  comment.rows = 2;
  comment.maxLength = 1000;
  comment.value = existing?.comment || '';
  // Capturar la consulta enviada, no el texto editable de una consulta posterior.
  const snapshot = LabFeedback.capture({
    initialReview,
    reviewHistory,
    schemaVersion: 1,
    key,
    runId,
    query: responseData.intent.query || $('submitted').textContent,
    mode,
    kind: row ? 'result' : 'interpretation',
    group: row && ['held', 'excluded', 'other-held'].includes(group) ? 'held' : group,
    displayGroup: group,
    sample: sampleInfo,
    provenance: responseData.provenance || null,
    llmInterpretation: responseData.llmInterpretation || null,
    rag: responseData.rag || null,
    checkedAt: responseData.checkedAt || null,
    intent: responseData.intent,
    result: row ? JSON.parse(JSON.stringify(row)) : null,
    retrievalText:
      responseData.variants?.find((v) => v.mode === mode)?.text || responseData.text || null,
  });
  function save() {
    if (!select.value && !comment.value.trim()) {
      feedback.delete(key);
      persistFeedback();
      return;
    }
    if (!feedback.has(key) && feedback.size >= 500) {
      storageError =
        'Límite de 500 evaluaciones. Exporta y borra las anteriores antes de continuar.';
      updateFeedbackStatus();
      return;
    }
    feedback.set(key, {
      ...snapshot,
      rating: select.value || null,
      comment: comment.value,
      updatedAt: new Date().toISOString(),
    });
    persistFeedback();
  }
  select.addEventListener('change', save);
  comment.addEventListener('input', save);
  box.append(label, select, commentLabel, comment);
  return box;
}
updateFeedbackStatus();
function cards(id, rows) {
  $(id).replaceChildren(
    ...rows.map((r) => {
      const card = node('article', '', 'card');
      card.append(
        node('h4', r.title),
        node('p', states[r.validation.status] || r.validation.status, 'status'),
      );
      if (r.testData) card.append(node('p', 'Ficha marcada como dato de prueba.', 'note'));
      for (const requirement of r.validation.requirements || []) {
        const state =
          requirement.status === 'satisfied'
            ? 'Cumple'
            : requirement.status === 'not_satisfied'
              ? 'No cumple'
              : 'Por confirmar';
        card.append(node('p', state + ': ' + criterion(requirement)));
        if (requirement.evidence)
          card.append(node('p', 'La ficha declara: ' + requirement.evidence.value, 'note'));
      }
      if (r.topicEvidence) {
        card.append(
          node(
            'p',
            r.topicEvidence.status === 'textual_support'
              ? 'Hay apoyo textual o equivalencias revisadas; no certifican el servicio.'
              : 'Sin apoyo textual suficiente para el interés.',
            'note',
          ),
        );
        for (const check of r.topicEvidence.checks) {
          card.append(
            node(
              'p',
              'Interés: ' +
                check.interest +
                (check.supported ? ' · respaldado' : ' · sin confirmar') +
                ' · Términos encontrados: ' +
                (check.matched.join(', ') || 'ninguno'),
              'note',
            ),
          );
          if (check.partialSource) {
            card.append(
              node(
                'p',
                'Coincidencia parcial. Por confirmar: ' + (check.unconfirmed || []).join(', '),
                'note',
              ),
              node('blockquote', check.partialSource.text),
            );
          }
          for (const alias of check.aliases || [])
            card.append(
              node(
                'p',
                'Interpretado como ' + alias.label + ': «' + alias.expression + '».',
                'note',
              ),
            );
          for (const source of check.sources) {
            card.append(
              node('p', 'Fuente: ' + (names[source.field] || source.field), 'note'),
              node('blockquote', source.text),
            );
          }
        }
      }
      card.append(
        node('h5', 'Texto recuperado para revisar tu búsqueda'),
        node('blockquote', r.fragment),
        node(
          'p',
          'Este fragmento expresa lo declarado en la ficha. Comprueba si responde a tu interés; no demuestra por sí solo actividades, frecuencia ni disponibilidad.',
          'note',
        ),
      );
      const explanation = responseData?.rag?.explanations?.find((e) => e.churchId === r.churchId);
      if (explanation) {
        card.append(
          node('h5', 'Explicación RAG · cita seleccionada por el modelo'),
          node('p', explanation.text),
        );
        for (const ref of explanation.references)
          card.append(
            node('p', 'Referencia ' + ref.id + ' · ' + (names[ref.field] || ref.field), 'note'),
          );
        for (const warning of explanation.unconfirmed) card.append(node('p', warning, 'note'));
      }
      const details = document.createElement('details');
      details.append(
        node('summary', 'Detalles técnicos'),
        node(
          'p',
          'Similitud coseno: ' + r.score.toFixed(3) + '. No es un porcentaje de compatibilidad.',
        ),
        node('p', 'Campo de origen: ' + (names[r.field] || r.field)),
      );
      card.append(details, reviewControl(r, id));
      return card;
    }),
  );
}
const comparison = node('section', '', 'panel');
comparison.hidden = true;
const methodLabel = node('label', 'Comparar método de recuperación');
methodLabel.htmlFor = 'method';
const method = document.createElement('select');
method.id = 'method';
const retrieval = node('p', '', 'note');
comparison.append(methodLabel, method, retrieval);
$('accepted-heading').before(comparison);
let responseData = null;
const exploratoryDetails = document.createElement('details'),
  exploratoryHeading = node('summary', 'Candidatos sin apoyo textual suficiente'),
  exploratoryCards = node('div', '', 'cards');
exploratoryCards.id = 'exploratory';
exploratoryDetails.append(
  exploratoryHeading,
  node(
    'p',
    'Estas fichas pasan las condiciones comprobadas, pero sus textos no respaldan suficientemente tu interés. No son recomendaciones confirmadas.',
    'note',
  ),
  exploratoryCards,
);
$('held-details').before(exploratoryDetails);
function showVariant(data) {
  currentMode = data.mode || 'full';
  $('query-review')?.remove();
  const queryReview = reviewControl(null, 'interpretation');
  queryReview.id = 'query-review';
  $('notice').after(queryReview);
  $('accepted-heading').textContent = data.needsClarification
    ? 'Consulta pendiente de aclaración'
    : data.intent.requirements.criteria.length
      ? 'Cumplen requisitos · pertinencia por revisar (' + data.accepted.length + ')'
      : 'Candidatos temáticos sin confirmar (' + data.accepted.length + ')';
  cards('exploratory', data.exploratory || []);
  exploratoryDetails.hidden = !data.exploratory?.length;
  exploratoryDetails.open = false;
  exploratoryHeading.textContent =
    'Explorar candidatos sin apoyo textual suficiente (' + (data.exploratory?.length || 0) + ')';
  if (data.topicStatus === 'insufficient_evidence')
    $('accepted-heading').textContent =
      'No encontramos apoyo textual suficiente para tu interés en esta muestra';
  else if (data.topicStatus === 'textual_support')
    $('accepted-heading').textContent =
      'Condiciones comprobadas y apoyo temático · revisa su utilidad (' +
      data.accepted.length +
      ')';
  cards('accepted', data.accepted);
  if (!data.accepted.length && !data.needsClarification)
    $('accepted').append(
      node(
        'p',
        'No hay resultados confirmados en esta muestra. Puedes ajustar el interés o explorar candidatos pendientes; esto no demuestra que el servicio no exista.',
      ),
    );
  const pending = data.held.filter((r) => r.validation.status === 'unknown'),
    excluded = data.held.filter((r) => r.validation.status === 'not_satisfied'),
    other = data.held.filter((r) => !['unknown', 'not_satisfied'].includes(r.validation.status));
  for (const [id, rows, title] of [
    ['held', pending, 'Falta información para confirmar'],
    ['excluded', excluded, 'No cumplen alguna condición'],
    ['other-held', other, 'No evaluables'],
  ]) {
    cards(id, rows);
    $(id + '-heading').textContent = title + ' (' + rows.length + ')';
    $(id + '-details').hidden = !rows.length;
    $(id + '-details').open = id === 'held' && !data.accepted.length && rows.length > 0;
  }
  retrieval.textContent =
    'Texto usado para recuperar: ' +
    (data.text || '') +
    ' · Los requisitos se comprueban por separado y no cambian al alternar.';
}
method.addEventListener('change', () => {
  const selected = responseData?.variants?.find((v) => v.mode === method.value);
  if (selected) {
    showVariant(selected);
    $('progress').textContent = 'Mostrando ' + method.selectedOptions[0].textContent + '.';
  }
});
document.querySelectorAll('[data-example]').forEach((button) =>
  button.addEventListener('click', () => {
    $('query').value = button.dataset.example;
    $('query').dispatchEvent(new Event('input'));
    $('query').focus();
  }),
);
const moreExamples = document.createElement('details');
moreExamples.append(
  node('summary', 'Más consultas para probar'),
  node(
    'p',
    'Estos ejemplos ayudan a explorar. Para una evaluación independiente, escribe también preguntas propias antes de mirar los resultados. No se garantiza que todos los ejemplos sean interpretados.',
    'note',
  ),
);
for (const query of [
  'Busco una iglesia con voluntariado.',
  'Necesito una iglesia en La Florida; me gustaría que se muevan hacia los de afuera.',
  'Busco una iglesia sin campamentos.',
  'Necesito una iglesia con rampa y baño accesible.',
  'Me interesa una comunidad que sirva a su barrio.',
  'Busco una iglesia con cursos; me interesa conocer su historia.',
  'Me interesa una iglesia que ofrezca atención neurológica gratuita.',
  'Necesito una iglesia con reuniones a medianoche los miércoles.',
  'Busco una iglesia en Ñuñoa o Macul.',
  'Me interesa reparar mi bicicleta.',
  '¿Hay alguna congregación con actividades para familias?',
  'Necesito una iglesia con ascensor; me interesa un ambiente acogedor.',
]) {
  const button = node('button', query);
  button.type = 'button';
  button.className = 'example-query';
  button.addEventListener('click', () => {
    $('query').value = query;
    $('query').dispatchEvent(new Event('input'));
    $('query').focus();
  });
  moreExamples.append(button);
}
$('submit').before(moreExamples);
$('confirm-search').addEventListener('click', async () => {
  const query = reviewQuery,
    revision = reviewRevision;
  if (busy || !query || !validatedReview) return;
  setBusy(true);
  $('error').hidden = true;
  $('results').hidden = true;
  $('progress').textContent =
    'Interpretando y consultando la muestra. La primera carga de Ollama puede tardar…';
  try {
    const response = await fetch('/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, review: validatedReview }),
        signal: AbortSignal.timeout(240000),
      }),
      data = await response.json();
    if (revision !== reviewRevision) return;
    if (!response.ok) throw Error(data.error || 'No se pudo consultar.');
    $('submitted').textContent = query;
    list(
      'requirements',
      data.intent.requirements.criteria.map(criterion),
      'Sin requisitos estructurados identificados.',
    );
    list(
      'interests',
      data.intent.interests.map((i) => i.text),
      'Sin intereses descriptivos identificados.',
    );
    list('unresolved', data.intent.requirements.unresolved, '');
    $('clarification').hidden = !data.intent.needsClarification;
    $('notice').textContent =
      (data.sampleDiagnostic?.message || data.doctrineDiagnostic?.message || data.notice) +
      ' Tiempo: ' +
      (data.elapsedMs / 1000).toFixed(1) +
      ' s.' +
      (data.excludedFragments
        ? ' Fragmentos omitidos por cambios o visibilidad: ' + data.excludedFragments + '.'
        : '');
    responseData = { ...data, llmInterpretation: interpretationAudit };
    if (data.rag) {
      const labels = {
        available: 'Explicaciones extractivas RAG disponibles.',
        abstained: 'El modelo se abstuvo de explicar.',
        no_evidence: 'Sin resultados respaldados para explicar.',
        unavailable:
          'Explicación LLM no disponible (' +
          (data.rag.code || 'error') +
          '). Se mantienen los resultados comprobados.',
        disabled: 'LLM desactivado.',
      };
      $('notice').textContent +=
        ' ' +
        (labels[data.rag.status] || '') +
        (data.rag.metrics
          ? ' Generación: ' + (data.rag.metrics.elapsedMs / 1000).toFixed(1) + ' s.'
          : '');
    }
    runId = crypto.randomUUID();
    comparison.hidden = !data.variants?.length;
    method.replaceChildren(
      ...(data.variants || []).map((v) => {
        const option = node(
          'option',
          v.mode === 'interest'
            ? 'Solo interés descriptivo (experimental)'
            : 'Consulta completa (referencia)',
        );
        option.value = v.mode;
        return option;
      }),
    );
    method.value = data.mode || 'full';
    showVariant(data);
    $('results').hidden = false;
    $('results').focus();
    $('progress').textContent = 'Consulta completada.';
  } catch (error) {
    if (revision !== reviewRevision) return;
    showError(
      error.name === 'TimeoutError'
        ? 'La consulta tardó demasiado. Conservamos tu texto para reintentar.'
        : error instanceof TypeError
          ? 'No pudimos conectar con el laboratorio. Conservamos tus campos; comprueba el servicio local y vuelve a intentar.'
          : error.message,
    );
    $('progress').textContent = 'Consulta sin completar.';
  } finally {
    setBusy(false);
  }
});

let reviewQuery = '',
  validatedReview = null,
  reviewRevision = 0;
function invalidateReview() {
  llmPanel.hidden = true;
  retryButton.hidden = true;
  reviewRevision++;
  validatedReview = null;
  $('confirm-search').disabled = true;
  $('results').hidden = true;
  $('review-plan').textContent = 'Cambios pendientes: actualiza la interpretación antes de buscar.';
}
for (const id of ['required-text', 'interest-text'])
  $(id).addEventListener('input', invalidateReview);
$('query').addEventListener('input', () => {
  interpretationAudit = null;
  initialReview = null;
  reviewHistory = [];
  llmPanel.hidden = true;
  invalidateReview();
  $('review').hidden = true;
  $('error').hidden = true;
  $('progress').textContent = 'Consulta modificada. Revisa su interpretación antes de buscar.';
});
async function preview(initial, internal = false) {
  if (busy && !internal) return;
  setBusy(true);
  const revision = ++reviewRevision;
  validatedReview = null;
  $('confirm-search').disabled = true;
  $('error').hidden = true;
  $('results').hidden = true;
  const query = initial ? $('query').value.trim() : reviewQuery,
    review = { requirementsText: $('required-text').value, interestText: $('interest-text').value };
  $('progress').textContent = 'Revisando condiciones e intereses…';
  try {
    if (initial) await statusReady;
    const response = await fetch(
        initial && (!sampleInfo || sampleInfo.mode === 'v2') ? '/review-rules' : '/interpret',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(initial ? { query } : { query, review }),
          signal: AbortSignal.timeout(125000),
        },
      ),
      data = await response.json();
    if (revision !== reviewRevision) return;
    if (!response.ok) throw Error(data.error || 'No se pudo interpretar.');
    if (initial) {
      initialReview = JSON.parse(JSON.stringify(data.review));
      reviewHistory = [];
      interpretationAudit = data.llm || null;
      showLlmProposal(null);
      if (data.trace) showRules(data, query);
    }
    reviewQuery = query;
    $('required-text').value = data.review.requirementsText;
    $('interest-text').value = data.review.interestText;
    const box = $('review-plan');
    box.replaceChildren(node('h3', 'Condiciones reconocidas'));
    for (const c of data.intent.requirements.criteria) box.append(node('p', criterion(c)));
    if (!data.intent.requirements.criteria.length)
      box.append(node('p', 'Sin condiciones estructuradas reconocidas.'));
    if (data.intent.needsClarification) {
      box.append(node('h3', 'Pendiente de aclarar'));
      for (const text of data.intent.requirements.unresolved) {
        box.append(node('p', text, 'warning'));
        const hint = data.clarifications?.find((item) => item.text === text)?.hint;
        if (hint) {
          box.append(node('p', hint.message));
          const edit = node('button', 'Editar esta condición');
          edit.type = 'button';
          edit.onclick = () => {
            const input = $('required-text'),
              at = input.value.indexOf(text);
            input.focus();
            if (at >= 0) input.setSelectionRange(at, at + text.length);
          };
          box.append(edit);
        }
        if (/^cerca de /iu.test(text))
          box.append(
            node(
              'p',
              '¿Qué comunas te sirven? Puedes escribir una o varias en el campo de condiciones.',
            ),
          );
      }
      box.append(
        node(
          'p',
          'Corrige las condiciones y actualiza la interpretación. No se ha consultado la muestra.',
        ),
      );
    }
    // Revalidar canales explícitos antes de habilitar la búsqueda, incluso tras separación automática.
    if (initial) {
      $('review').hidden = false;
      await preview(false, true);
      if ($('error').hidden) $('review').focus();
      return;
    }
    if (!data.intent.needsClarification) {
      if (JSON.stringify(reviewHistory.at(-1)?.review) !== JSON.stringify(data.review))
        reviewHistory.push({ at: new Date().toISOString(), review: { ...data.review } });
      validatedReview = { ...data.review };
      $('confirm-search').disabled = false;
    }
    $('review').hidden = false;
    $('progress').textContent = 'Interpretación disponible. Revisa y confirma para buscar.';
  } catch (error) {
    if (revision !== reviewRevision) return;
    showError(
      error.name === 'TimeoutError'
        ? 'La interpretación tardó demasiado. Conservamos los campos.'
        : error instanceof TypeError
          ? 'No pudimos conectar con el laboratorio. Conservamos tus campos; comprueba el servicio local y reintenta.'
          : error.message,
    );
    $('progress').textContent = 'No se pudo completar la revisión.';
  } finally {
    if (!internal) setBusy(false);
  }
}
$('search').addEventListener('submit', (event) => {
  event.preventDefault();
  preview(true);
});
$('validate-review').addEventListener('click', () => preview(false));

// La propuesta LLM solo cambia los campos mediante una acción explícita del usuario.
const llmPanel = node('section', '', 'panel');
llmPanel.hidden = true;
$('review-plan').before(llmPanel);
const sourcePanel = node('section', '', 'panel');
llmPanel.before(sourcePanel);
function showRules(data, query) {
  sourcePanel.replaceChildren(node('h3', 'Lectura de la consulta original'));
  for (const item of data.trace || []) {
    const source = item.source || item.text;
    if (item.kind === 'interest' || item.kind === 'ambiguous')
      sourcePanel.append(
        node('p', (item.kind === 'interest' ? 'Interés' : 'Pendiente de aclarar') + ' · ' + source),
      );
    else
      for (const c of item.criteria || [])
        sourcePanel.append(
          node(
            'p',
            (c.polarity === 'exclude'
              ? 'Negación'
              : Array.isArray(c.value)
                ? 'Alternativas'
                : 'Condición') +
              ' · ' +
              criterion(c) +
              ' — ' +
              source,
          ),
        );
  }
  if (!data.modelAvailable) return;
  const ask = node('button', 'Solicitar otra interpretación al modelo');
  ask.type = 'button';
  sourcePanel.append(ask);
  ask.onclick = async () => {
    const revision = reviewRevision;
    if (busy || reviewQuery !== query) return;
    ask.disabled = true;
    try {
      const r = await fetch('/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(125000),
      });
      if (!r.ok) throw Error();
      const reply = await r.json();
      if (revision === reviewRevision && !busy && ask.isConnected)
        showLlmProposal(reply.llm, data.intent);
    } catch {
      if (revision === reviewRevision && ask.isConnected)
        showError('No se pudo consultar el modelo. Puedes continuar editando.');
    } finally {
      ask.disabled = false;
    }
  };
}
function showLlmProposal(llm, rulesIntent) {
  llmPanel.replaceChildren();
  llmPanel.hidden = !llm || llm.status === 'disabled';
  if (llmPanel.hidden) return;
  llmPanel.append(node('h3', 'Propuesta del modelo · pendiente de revisión'));
  if (llm.status !== 'proposal') {
    llmPanel.append(
      node(
        'p',
        rulesIntent && !rulesIntent.needsClarification
          ? 'La interpretación por reglas está lista. El modelo no añadió una propuesta válida; puedes revisar las condiciones e intereses y continuar.'
          : 'El modelo no pudo aclarar esta consulta. Revisa los campos pendientes; no se ha descartado ninguna condición.',
        'note',
      ),
    );
    const detail = node('details');
    detail.append(node('summary', 'Detalles del modelo'), node('p', llm.code || llm.status));
    llmPanel.append(detail);
    return;
  }
  if (llm.provenance?.source === 'rules')
    llmPanel.append(
      node(
        'p',
        'Lectura por reglas disponible para revisar. El modelo no resolvió toda la consulta.',
      ),
    );
  llmPanel.append(
    node(
      'p',
      'Compara cada frase con tu consulta original. Aplicar la propuesta modifica los campos; después debes validarlos y confirmar la búsqueda.',
      'note',
    ),
  );
  for (const c of llm.clauses) {
    llmPanel.append(
      node('blockquote', c.source),
      node(
        'p',
        (c.kind === 'requirement'
          ? 'Condición'
          : c.kind === 'interest'
            ? 'Interés'
            : 'Ambigüedad') +
          ': ' +
          c.normalized,
      ),
    );
  }
  if (llm.intent.needsClarification)
    llmPanel.append(
      node(
        'p',
        'La propuesta conserva partes sin resolver. Puedes editar los campos para aclararlas.',
        'warning',
      ),
    );
  const apply = node('button', 'Usar propuesta en los campos');
  apply.id = 'apply-llm-proposal';
  apply.type = 'button';
  apply.addEventListener('click', () => {
    if (busy || llmPanel.hidden) return;
    $('required-text').value = llm.review.requirementsText;
    $('interest-text').value = llm.review.interestText;
    interpretationAudit = { ...llm, acceptedByUser: true };
    invalidateReview();
    $('required-text').focus();
  });
  llmPanel.append(apply);
}
