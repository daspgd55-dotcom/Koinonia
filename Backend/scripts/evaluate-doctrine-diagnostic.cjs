const fs = require('node:fs'),
  path = require('node:path');
const base = '../src/services/',
  root = path.resolve(__dirname, '../..'),
  cases = require('./fixtures/doctrine-diagnostic.json');
async function main() {
  const phase = process.argv[2];
  if (!['before', 'after'].includes(phase)) throw Error('phase');
  if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const corpus = require('../../outputs/search-sample-v2/active-vectors.json'),
    cfg = require(base + 'semantic/config').config({
      SEMANTIC_SEARCH_ENABLED: 'true',
      SEMANTIC_MODEL_DIGEST: corpus.model.digest,
      SEMANTIC_OLLAMA_URL: 'http://127.0.0.1:11436',
      SEMANTIC_TIMEOUT_MS: '60000',
    });
  const { localRepository, mongoReader } = require(base + 'semantic/local-repository'),
    uri = require('dotenv').parse(fs.readFileSync(path.join(root, 'Backend/.env'))).MONGO_URI;
  const repo = localRepository({ identity: cfg.identity, readChurches: mongoReader(uri) }),
    snapshot = await repo.load({
      namespace: require(base + 'semantic/contracts').namespace(cfg.identity),
      signal: AbortSignal.timeout(30000),
    });
  const { eligible } = require(base + 'church-embedding-document.lab'),
    { publicChurch } = require(base + 'church.service');
  const visible = snapshot.churches.filter(eligible).map(publicChurch),
    tags = require('../../Frontend/src/catalog.js').catalog.doctrinalTags;
  const getTags = (c) =>
    Array.isArray(c.doctrine?.characteristics) ? c.doctrine.characteristics : [];
  const counts = Object.fromEntries(
    tags.map((t) => [t, visible.filter((c) => getTags(c).includes(t)).length]),
  );
  const search = require(base + 'semantic/search').createSearch({
    config: cfg,
    provider: require(base + 'semantic/ollama').ollama({
      identity: cfg.identity,
      baseUrl: cfg.baseUrl,
    }),
    repository: { load: async () => snapshot },
  });
  const dir = path.join(root, 'outputs/search-sample-v2/doctrine-diagnostic');
  fs.mkdirSync(dir, { recursive: true });
  const rows = [];
  for (const [query] of cases) {
    const review = require(base + 'semantic/llm-rag.lab').rulesReview(query, 'audit');
    const raw = require(base + 'free-search-intent.lab').interpretFreeText(query);
    const r = review ? await search(review.review, { signal: AbortSignal.timeout(65000) }) : null;
    if (r?.status === 'unavailable') throw Error(r.code);
    const pending = raw.requirements.unresolved;
    const feedback =
      phase === 'after'
        ? pending.map((s) => require(base + 'doctrine-diagnostic.lab').clarify(s)).filter(Boolean)
        : pending.map((s) =>
            /sana doctrina/i.test(s)
              ? 'ambiguous'
              : /prosperidad/i.test(s)
                ? 'unverifiable'
                : 'generic',
          );
    rows.push({
      query,
      criteria: (review?.intent || raw).requirements.criteria,
      pending,
      feedback,
      accepted: r?.accepted?.length ?? null,
      diagnostic: r?.doctrineDiagnostic || null,
    });
  }
  const report = {
    phase,
    checkedAt: new Date().toISOString(),
    sampleHash: snapshot.provenance.sampleHash,
    sampled: new Set(corpus.items.map((i) => i.churchId)).size,
    eligible: visible.length,
    publicNonempty: visible.filter((c) => getTags(c).length).length,
    counts,
    rows,
  };
  fs.writeFileSync(path.join(dir, phase + '.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase, counts, completed: rows.length }));
}
main().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
