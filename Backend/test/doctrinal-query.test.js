const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { interpret } = require('../src/services/requirement-interpretation.lab');
const { rulesReview } = require('../src/services/semantic/llm-rag.lab');
const { catalog } = require('../../Frontend/src/catalog.js');
test('vocabulario doctrinal completo con formulación declarativa', () => {
  for (const value of catalog.doctrinalTags) {
    const q = 'Quisiera una iglesia que afirme ' + value;
    const p = rulesReview(q, 'test');
    assert.deepEqual(
      p?.intent.requirements.criteria,
      [{ field: 'doctrine.characteristics', value, polarity: 'include' }],
      q,
    );
  }
});
test('Trinidad admite comuna, negación y dos criterios distintos', () => {
  assert.deepEqual(
    interpret('Quisiera una iglesia que crea en la Trinidad en Macul').criteria.map((c) => c.value),
    ['Santa Trinidad', 'Macul'],
  );
  assert.equal(interpret('Que no crea en la Trinidad').criteria[0].polarity, 'exclude');
  assert.deepEqual(
    interpret('Una iglesia que crea en la Trinidad y que profese Sola Scriptura').criteria.map(
      (c) => c.value,
    ),
    ['Santa Trinidad', 'Sola Scriptura'],
  );
});
test('criterios ambiguos, incompatibles y fuera del catálogo permanecen pendientes', () => {
  for (const q of [
    'Que no sea una iglesia de prosperidad',
    'Que sea Sana Doctrina',
    'Una iglesia que crea en la Trinidad y que no crea en la Trinidad',
    'Una iglesia que crea en la Trinidad o en dones espirituales',
    'Una iglesia que crea en campamentos',
  ]) {
    assert.ok(interpret(q).unresolved.length, q);
    assert.equal(rulesReview(q, 'test'), null, q);
  }
});
test('una etiqueta ausente deja la postura desconocida incluso cuando se pide excluirla', () => {
  const { evaluateChurch } = require('../src/services/search-requirements.lab');
  const church = {
    _id: 'example',
    active: true,
    metadata: { dataStatus: 'published' },
    doctrine: { characteristics: [] },
  };
  const yes = interpret('Quisiera una iglesia que crea en la Trinidad'),
    no = interpret('Que no crea en la Trinidad');
  assert.equal(evaluateChurch(church, no).status, 'unknown');
  church.doctrine.characteristics.push('Santa Trinidad');
  assert.equal(evaluateChurch(church, yes).status, 'satisfied');
  assert.equal(evaluateChurch(church, no).status, 'not_satisfied');
});
