const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { catalog } = require('../../Frontend/src/catalog.js');
const grammar = require('../src/services/requirement-interpretation.lab');
const { modelCatalog, validateProposal } = require('../src/services/semantic/llm-rag.lab');
const proposal = (normalized) => ({ clauses: [{ id: 0, kind: 'requirement', normalized }] });
test('cada valor de la ficha soportado tiene al menos una representación para el modelo', () => {
  const keys = {
    'community.activities': 'activities',
    'community.ministries': 'ministries',
    'community.targetGroups': 'targetGroups',
    'community.musicalStyles': 'musicalStyles',
    'christianIdentity.languages': 'languages',
    'christianIdentity.denomination': 'denominations',
    'christianIdentity.branch': 'branches',
    'doctrine.characteristics': 'doctrinalTags',
    'location.commune': 'communes',
  };
  for (const [field, key] of Object.entries(keys)) {
    assert.deepEqual(new Set(grammar.catalog()[field]), new Set(catalog[key]));
    assert.equal(modelCatalog()[field].length, catalog[key].length);
  }
});
test('ningún filtro parcial ni relacionado sustituye una cláusula desconocida', () => {
  for (const [source, normalized] of [
    ['Necesito una iglesia con rampa y fisioterapia', 'Busco iglesia con rampa'],
    ['Busco una iglesia con psicoterapia', 'Busco iglesia con ministerio de Consejería'],
    ['Iglesia con Santa Cena', 'Busco iglesia con Eucaristía'],
    ['Busco iglesia en Macul o Santiago', 'Busco iglesia en Macul'],
  ])
    assert.throws(() => validateProposal(source, proposal(normalized)));
});
test('rastrea posición original y exige identidad de campo, polaridad y valores', () => {
  const query = '¿Hay alguna iglesia luterana en San Miguel?',
    r = validateProposal(query, proposal('Busco iglesia luterana en San Miguel'));
  assert.equal(query.slice(r.clauses[0].start, r.clauses[0].end), query);
  assert.equal(r.clauses[0].criteria.length, 2);
  assert.ok(r.requiresAcceptance);
});
