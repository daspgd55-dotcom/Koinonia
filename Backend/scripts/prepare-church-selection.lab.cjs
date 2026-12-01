// Selección reproducible, sin acceso a base ni generación de textos.
const VERSION = 'public-prose-commune-diversity-v2',
  proseFields = new Set([
    'identification.description',
    'identification.distinctiveFeatures',
    'community.description',
    'doctrine.officialStatement',
  ]);
const body = (d) => d.text.split('\n').slice(1).join('\n').normalize('NFC').toLowerCase();
function select(candidates, limit) {
  const selected = [],
    counts = new Map(),
    seen = new Set(),
    remaining = new Map(candidates.map((c) => [c.id, c]));
  const novelty = (c) => c.docs.reduce((n, d) => n + Number(!seen.has(body(d))), 0);
  function take(pool) {
    const row = pool.sort(
      (a, b) =>
        (counts.get(a.commune) || 0) - (counts.get(b.commune) || 0) ||
        novelty(b) - novelty(a) ||
        a.id.localeCompare(b.id),
    )[0];
    if (!row) return;
    selected.push(row);
    remaining.delete(row.id);
    counts.set(row.commune, (counts.get(row.commune) || 0) + 1);
    row.docs.forEach((d) => seen.add(body(d)));
  }
  // Hasta 80% con prosa; resto permite fichas incompletas. Sin cuotas doctrinales ni inferencias de calidad.
  const budget = Math.ceil(limit * 0.8);
  while (selected.length < budget) {
    const pool = [...remaining.values()].filter((c) =>
      c.docs.some((d) => proseFields.has(d.source.field)),
    );
    if (!pool.length) break;
    take(pool);
  }
  while (selected.length < limit && remaining.size) {
    const all = [...remaining.values()],
      sparse = all.filter((c) => !c.docs.some((d) => proseFields.has(d.source.field)));
    take(sparse.length ? sparse : all);
  }
  return selected;
}
module.exports = { VERSION, proseFields, body, select };
