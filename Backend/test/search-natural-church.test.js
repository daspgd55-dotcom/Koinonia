const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab'),
  { evaluateChurch } = require('../src/services/search-requirements.lab'),
  { validateProposal } = require('../src/services/semantic/llm-rag.lab');
const cases = [
  ['Iglesia bautista en puente alto', 'Bautista', 'Puente Alto'],
  ['Busco Iglesia presbiteriana en Providencia', 'Presbiteriana', 'Providencia'],
  ['Busco Iglesia presbiteriana en Macul', 'Presbiteriana', 'Macul'],
  ['Busco Iglesia bautista en La florida', 'Bautista', 'La Florida'],
  ['Iglesia presbiteriana en Providencia', 'Presbiteriana', 'Providencia'],
];
test('formas sin artículo conservan denominación y comuna', () => {
  for (const [query, denomination, commune] of cases) {
    const r = interpretFreeText(query);
    assert.equal(r.needsClarification, false, query);
    assert.deepEqual(
      r.requirements.criteria.map((c) => [c.field, c.value]),
      [
        ['christianIdentity.denomination', denomination],
        ['location.commune', commune],
      ],
    );
  }
});
test('cristiana aporta contexto, no se convierte en denominación inventada', () => {
  const r = interpretFreeText('iglesia cristiana en La Florida.');
  assert.equal(r.needsClarification, false);
  assert.equal(r.requirements.criteria.length, 1);
  assert.equal(r.requirements.criteria[0].value, 'La Florida');
});
test('disposición espiritual es interés, evangelismo requiere dato público', () => {
  const love = interpretFreeText('iglesia donde amen a Dios');
  assert.equal(love.needsClarification, false);
  assert.equal(love.interests[0].text, 'amar a Dios');
  assert.equal(love.requirements.criteria.length, 0);
  const evangelism = interpretFreeText('Una iglesia donde evangelicen');
  assert.equal(evangelism.needsClarification, false);
  assert.equal(evangelism.requirements.criteria[0].field, 'community.ministries');
  assert.equal(evangelism.requirements.criteria[0].value, 'Evangelismo');
});
test('el modelo no puede quitar presbiteriana ni sustituirla por bautista', () => {
  for (const normalized of [
    'Busco iglesia en Providencia',
    'Busco iglesia bautista en Providencia',
  ])
    assert.throws(() =>
      validateProposal('Iglesia presbiteriana en Providencia', {
        clauses: [{ id: 0, kind: 'requirement', normalized }],
      }),
    );
});
test('denominación exacta pública; falta/oculta/pendiente no es cumplimiento', () => {
  const req = interpretFreeText(cases[0][0]).requirements,
    church = {
      _id: '111111111111111111111111',
      active: true,
      metadata: { dataStatus: 'published' },
      identification: { name: 'Iglesia Bautista de ejemplo' },
      location: { commune: 'Puente Alto' },
      christianIdentity: { denomination: 'Bautista' },
    };
  assert.equal(evaluateChurch(church, req).status, 'satisfied');
  assert.equal(
    evaluateChurch({ ...church, christianIdentity: { denomination: 'Presbiteriana' } }, req).status,
    'not_satisfied',
  );
  for (const denomination of [undefined, 'Por confirmar'])
    assert.equal(
      evaluateChurch({ ...church, christianIdentity: { denomination } }, req).status,
      'unknown',
    );
});
test('no se aceptan sufijos desconocidos ni condiciones contradictorias', () => {
  for (const query of [
    'Iglesia bautista en La Florida con terapia gratuita',
    'Iglesia presbiteriana sin presbiteriana',
    'Iglesia donde amen a Dios pero sin diezmo',
  ])
    assert.equal(interpretFreeText(query).needsClarification, true, query);
});
