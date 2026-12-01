const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  { assessTopics: before } = require('./fixtures/topic-evidence-baseline-v1.cjs'),
  { assessTopics: after } = require('../src/services/search-topic-evidence.lab');
const sample = JSON.parse(
    fs.readFileSync('outputs/church-embeddings-local/expanded-vectors-v1.json', 'utf8'),
  ),
  suite = require('./fixtures/hybrid-benchmark-v1.json').filter((c) => c.split === 'adjustment'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab');
const rows = [];
for (const c of suite) {
  const intent = interpretFreeText(c.query);
  if (!intent.interests.length) continue;
  const input = {
      intent,
      accepted: [
        ...new Map(sample.items.map((d) => [d.churchId, { churchId: d.churchId }])).values(),
      ],
      held: [],
    },
    old = before(input, sample.items),
    next = after(input, sample.items);
  rows.push({
    id: c.id,
    query: c.query,
    old: old.accepted.map((r) => r.churchId),
    next: next.accepted.map((r) => r.churchId),
    evidence: next.accepted.map((r) => r.topicEvidence),
  });
}
const final = require('./fixtures/topic-final-v2.json').map((c) => {
  const input = {
      intent: { interests: [{ text: c.interest }] },
      accepted: [{ churchId: 'fixture' }],
      held: [],
    },
    docs = [
      {
        churchId: 'fixture',
        text: 'Iglesia: Fixture\nDescripción: ' + c.body,
        source: { field: 'identification.description' },
      },
    ];
  const old = before(input, docs).accepted.length > 0,
    next = after(input, docs).accepted.length > 0;
  return { ...c, old, next, oldPass: old === c.expected, pass: next === c.expected };
});
const held = { churchId: 'excluded', validation: { status: 'not_satisfied' } },
  input = { intent: { interests: [{ text: 'ayuda social' }] }, accepted: [], held: [held] };
assert.deepEqual(after(input, sample.items).held, [held]);
assert.equal(after(input, sample.items).accepted.length, 0);
const report = {
  createdAt: new Date().toISOString(),
  note: 'Comparación offline sobre artefacto fijo; no mide ranking ni revisa vigencia de MongoDB. Ajuste usa solo intereses; conserva candidatos iguales. Final usa pasajes sintéticos reservados.',
  rows,
  final,
  summary: {
    finalCases: final.length,
    baselineCorrect: final.filter((r) => r.oldPass).length,
    newCorrect: final.filter((r) => r.pass).length,
    improvements: final.filter((r) => !r.oldPass && r.pass).length,
    regressions: final.filter((r) => r.oldPass && !r.pass).length,
  },
};
fs.mkdirSync('outputs/search-diagnostics/topic-v2', { recursive: true });
fs.writeFileSync(
  'outputs/search-diagnostics/topic-v2/comparison.json',
  JSON.stringify(report, null, 2),
);
console.log(
  JSON.stringify({
    adjustment: rows.map((r) => ({ id: r.id, old: r.old.length, next: r.next.length })),
    summary: report.summary,
    failures: final.filter((r) => !r.pass),
  }),
);
