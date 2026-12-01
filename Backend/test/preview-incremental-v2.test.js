const test = require('node:test'),
  assert = require('node:assert/strict');
const { summarize } = require('../scripts/preview-incremental-v2.cjs');
const { prepareChurch, planSync } = require('../src/services/church-embedding-document.lab');
const base = {
  _id: '111111111111111111111111',
  active: true,
  metadata: { dataStatus: 'published' },
  identification: { name: 'Ejemplo', description: 'Descripción' },
  location: { commune: 'Macul', accessibilityDetails: { elevator: 'unknown' } },
  doctrine: { characteristics: ['Santa Trinidad'] },
};
const docs = (c) => prepareChurch(c).filter((d) => !d.source.field.startsWith('location.'));
const selection = (c) => [
  { id: c._id, commune: c.location.commune, updatedAt: c.updatedAt || null },
];
function simulate(edit, { excluded = null, previous = true } = {}) {
  const c = structuredClone(base);
  edit(c);
  const old = docs(base),
    current = docs(c),
    items = excluded ? [] : current,
    delta = planSync(items, old);
  const changed = new Set(delta.upsert.map((d) => d._id));
  const plan = {
    items,
    source: {
      selection: excluded ? [] : selection(c),
      exclusions: excluded ? [{ id: c._id, reason: excluded }] : [],
    },
    changes: {
      generate: [...changed],
      reuse: items.filter((d) => !changed.has(d._id)).map((d) => d._id),
      remove: delta.remove,
    },
  };
  return summarize(
    { items: old },
    plan,
    previous ? { source: { selection: selection(base) } } : null,
    excluded === 'selection_limit' ? current : [],
  );
}
test('retirar doctrina conserva la descripción pública', () => {
  const [r] = simulate((c) => {
    c.doctrine.characteristics = [];
  });
  assert.deepEqual([r.usable, r.generate, r.reuse, r.retire], [1, 0, 1, 1]);
  assert.match(r.structured.join(), /doctrinal/);
});
test('nueva comuna invalida la cabecera de todos los textos', () => {
  const [r] = simulate((c) => {
    c.location.commune = 'Ñuñoa';
  });
  assert.deepEqual([r.usable, r.generate, r.reuse, r.retire], [0, 2, 0, 0]);
  assert.match(r.structured.join(), /Macul → Ñuñoa/);
  assert.deepEqual(
    simulate(
      (c) => {
        c.location.commune = 'Ñuñoa';
      },
      { previous: false },
    )[0].structured,
    [],
  );
});
test('ascensor afirmativo o negativo carece de valor histórico en los textos', () => {
  for (const state of ['yes', 'no']) {
    const [r] = simulate((c) => {
      c.updatedAt = '2026-11-30';
      c.location.accessibilityDetails.elevator = state;
    });
    assert.deepEqual([r.usable, r.generate, r.reuse, r.retire], [2, 0, 2, 0]);
    assert.deepEqual(r.structured, []);
  }
});
test('salir por selección conserva textos vigentes hasta activar el plan; ocultarse los invalida', () => {
  const [limit] = simulate(() => {}, { excluded: 'selection_limit' }),
    [draft] = simulate(
      (c) => {
        c.active = false;
      },
      { excluded: 'inactive' },
    );
  assert.equal(limit.usable, 2);
  assert.equal(draft.usable, 0);
  assert.equal(limit.retire, 2);
  assert.equal(draft.retire, 2);
  assert.notDeepEqual(limit.causes, draft.causes);
});
