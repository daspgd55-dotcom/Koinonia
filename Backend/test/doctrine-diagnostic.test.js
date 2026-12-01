const test = require('node:test'),
  assert = require('node:assert/strict');
const { diagnose, clarify } = require('../src/services/doctrine-diagnostic.lab');
const { interpretFreeText } = require('../src/services/free-search-intent.lab');
const loc = { field: 'location.commune', value: 'Macul', polarity: 'include' },
  tag = { field: 'doctrine.characteristics', value: 'Santa Trinidad', polarity: 'include' };
const held = (a, b, criterion = tag) => [
  {
    validation: {
      requirements: [
        { ...loc, status: a },
        { ...criterion, status: b },
      ],
    },
  },
];
test('localidad, dato desconocido y exclusión explícitamente incompatible', () => {
  assert.equal(diagnose([loc, tag], held('not_satisfied', 'unknown')).code, 'location');
  assert.equal(diagnose([loc, tag], held('satisfied', 'unknown')).code, 'unconfirmed');
  const exclusion = { ...tag, polarity: 'exclude' };
  assert.equal(
    diagnose([loc, exclusion], held('satisfied', 'unknown', exclusion)).code,
    'unverifiable',
  );
  assert.equal(
    diagnose([loc, exclusion], held('satisfied', 'not_satisfied', exclusion)).code,
    'declared_conflict',
  );
  assert.equal(diagnose([loc], []), null);
});
test('la edición puede conservar el prefijo geográfico y aislar la expresión pendiente', () => {
  for (const [tail, expected] of [
    ['que sea de sana doctrina', 'ambiguous'],
    ['que no sea de prosperidad', 'unverifiable'],
  ]) {
    const i = interpretFreeText('Busco iglesia en Macul y ' + tail);
    assert.equal(i.requirements.criteria[0].value, 'Macul');
    assert.deepEqual(i.requirements.unresolved, [tail]);
    assert.equal(clarify(tail).code, expected);
  }
});
