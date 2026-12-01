const fs = require('node:fs/promises'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { createHash } = require('node:crypto');
const { buildIntent, assessCandidates } = require('../src/services/search-intent.lab'),
  { prepareChurch } = require('../src/services/church-embedding-document.lab');
async function main() {
  const started = Date.now(),
    deadline = started + 480000,
    suite = require('./fixtures/hybrid-benchmark-v1.json'),
    out = path.resolve('outputs/search-diagnostics/benchmark-v1');
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(path.join(out, 'expectations.json'), JSON.stringify(suite, null, 2));
  const root = path.resolve(__dirname, '../..'),
    database = 'koinonia_synthetic_test_v2_local';
  require('node:dns').setServers(['1.1.1.1']);
  const env = require('dotenv').parse(await fs.readFile(path.join(root, 'Backend/.env'), 'utf8')),
    uri = env.MONGO_URI;
  if (
    !uri ||
    !/^mongodb(?:\+srv)?:\/\//.test(uri) ||
    decodeURIComponent(
      uri
        .slice(uri.indexOf('://') + 3)
        .split('/')
        .slice(1)
        .join('/')
        .split('?')[0],
    ) !== database
  )
    throw Error('DATABASE_NOT_AUTHORIZED');
  const sample = JSON.parse(
      await fs.readFile(
        path.join(root, 'outputs/church-embeddings-local/expanded-vectors-v1.json'),
        'utf8',
      ),
    ),
    ids = [...new Set(sample.items.map((x) => x.churchId))];
  assert.equal(ids.length, 20);
  const { MongoClient, ObjectId } = require('mongoose').mongo,
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 30000,
    });
  let churches;
  try {
    await client.connect();
    churches = await client
      .db(database)
      .collection('churches')
      .find(
        { _id: { $in: ids.map((id) => new ObjectId(id)) } },
        {
          projection: {
            _id: 1,
            active: 1,
            mergedInto: 1,
            metadata: 1,
            'importInfo.batchId': 1,
            privateFields: 1,
            identification: 1,
            christianIdentity: 1,
            doctrine: 1,
            community: 1,
            location: 1,
            updatedAt: 1,
          },
        },
      )
      .toArray();
  } finally {
    await client.close();
  }
  const current = new Map(churches.flatMap(prepareChurch).map((d) => [d._id, d])),
    valid = sample.items.filter((d) => current.get(d._id)?.textHash === d.textHash),
    candidates = valid.map((d) => ({
      churchId: d.churchId,
      title: d.title,
      field: d.source.field,
    }));
  const { interpretFreeText } = require('../src/services/free-search-intent.lab'),
    { filterCandidates } = require('../src/services/search-requirements.lab'),
    { assessTopics } = require('../src/services/search-topic-evidence.lab'),
    { inventory, embed, cosine } = require('../src/services/local-embeddings.lab');
  const canonical = (cs) =>
    JSON.stringify(
      cs
        .map((c) => ({ ...c, value: Array.isArray(c.value) ? [...c.value].sort() : c.value }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    );
  const report = {
    createdAt: new Date().toISOString(),
    suiteHash: createHash('sha256').update(JSON.stringify(suite)).digest('hex'),
    snapshotHash: createHash('sha256').update(JSON.stringify(churches)).digest('hex'),
    readCount: churches.length,
    validFragments: valid.length,
    rows: [],
    limits: { totalMs: 480000, requestMs: 180000 },
    versions: await require('./search-diagnostics.cjs').versions(),
  };
  const file = path.join(out, 'report-' + report.createdAt.replace(/[:.]/g, '-') + '.json');
  const watchdog = setTimeout(() => {
    console.error('BATCH_DEADLINE');
    process.exit(2);
  }, 480000);
  let modelError = null;
  try {
    assert.deepEqual(await inventory('http://127.0.0.1:11435'), sample.model);
  } catch {
    modelError = 'MODEL_UNAVAILABLE_OR_CHANGED';
  }
  for (const c of suite) {
    const at = Date.now(),
      intent = interpretFreeText(c.query),
      row = { id: c.id, split: c.split, category: c.category, query: c.query, intent };
    row.interpretationPass =
      intent.needsClarification === c.expected.clarify &&
      (c.expected.clarify ||
        canonical(intent.requirements.criteria) === canonical(c.expected.criteria));
    const oracle = filterCandidates(candidates, churches, {
      criteria: c.expected.criteria,
      unresolved: [],
    });
    row.expectedEligible = c.expected.criteria.length
      ? oracle.accepted.map((r) => r.churchId).sort()
      : [...new Set(candidates.map((r) => r.churchId))].sort();
    if (intent.needsClarification) row.retrieval = 'blocked';
    else if (modelError || Date.now() > deadline - 180000)
      row.retrieval = modelError || 'budget_skip';
    else
      try {
        const text = intent.interests.map((i) => i.text).join('\n') || c.query,
          result = await embed([{ text }], 'query', {}),
          ranked = valid
            .map((d) => ({
              churchId: d.churchId,
              title: d.title,
              fragment: d.text,
              field: d.source.field,
              score: cosine(result.vectors[0], d.embedding),
            }))
            .sort((a, b) => b.score - a.score || a.churchId.localeCompare(b.churchId));
        const assessed = require('../src/services/search-intent.lab').assessFreeTextCandidates(
            ranked,
            churches,
            c.query,
          ),
          themed = assessTopics(assessed, valid);
        row.retrieval = 'executed';
        row.filterPass =
          JSON.stringify(assessed.accepted.map((x) => x.churchId).sort()) ===
          JSON.stringify(row.expectedEligible);
        row.top3 = assessed.accepted.slice(0, 3);
        row.topicStatus = themed.topicStatus;
        row.displayed = themed.accepted.map((x) => ({ id: x.churchId, title: x.title }));
        const relevant = new Set(
          valid
            .filter(
              (d) =>
                c.expected.topic &&
                c.expected.topic !== 'NONE' &&
                d.text.split('\n').slice(1).join('\n').includes(c.expected.topic),
            )
            .map((d) => d.churchId),
        );
        row.proxyRelevantIds = [...relevant];
        row.proxyHit3 =
          c.expected.topic && c.expected.topic !== 'NONE'
            ? row.top3.some((x) => relevant.has(x.churchId))
            : null;
        row.abstentionPass = c.expected.topic === 'NONE' ? themed.accepted.length === 0 : null;
      } catch {
        row.retrieval = 'error';
      }
    row.ms = Date.now() - at;
    report.rows.push(row);
    await fs.writeFile(file, JSON.stringify(report, null, 2));
    console.log(
      JSON.stringify({
        id: row.id,
        split: row.split,
        interpretation: row.interpretationPass,
        retrieval: row.retrieval,
        filter: row.filterPass,
        hit3: row.proxyHit3,
        ms: row.ms,
      }),
    );
  }
  report.pairs = [...new Set(suite.filter((c) => c.equivalent).map((c) => c.pair))].map((pair) => {
    const cs = suite.filter((c) => c.pair === pair),
      rs = cs.map((c) => report.rows.find((r) => r.id === c.id));
    return {
      pair,
      ids: cs.map((c) => c.id),
      sameInterpretation:
        rs[0].intent.needsClarification === rs[1].intent.needsClarification &&
        canonical(rs[0].intent.requirements.criteria) ===
          canonical(rs[1].intent.requirements.criteria),
      note: 'La equivalencia temática se evalúa aparte; no exige el mismo ranking.',
    };
  });
  report.summary = ['adjustment', 'final'].map((split) => {
    const rows = report.rows.filter((r) => r.split === split);
    return {
      split,
      total: rows.length,
      interpretation: rows.filter((r) => r.interpretationPass).length,
      executed: rows.filter((r) => r.retrieval === 'executed').length,
      filterFailures: rows.filter((r) => r.filterPass === false).length,
      hit3: rows.filter((r) => r.proxyHit3 === true).length,
      topicCases: rows.filter((r) => r.proxyHit3 !== null && r.proxyHit3 !== undefined).length,
      abstentionFailures: rows.filter((r) => r.abstentionPass === false).length,
    };
  });
  report.elapsedMs = Date.now() - started;
  await fs.writeFile(file, JSON.stringify(report, null, 2));
  clearTimeout(watchdog);
  console.log(JSON.stringify({ file, summary: report.summary }));
}
main().catch((e) => {
  console.error(e.name === 'AssertionError' ? e.message : 'BENCHMARK_FAILED');
  process.exitCode = 1;
});
