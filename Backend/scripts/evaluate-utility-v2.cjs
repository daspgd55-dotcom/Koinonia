const fs = require('node:fs'),
  path = require('node:path');
const cases = require('./fixtures/utility-v2.json'),
  root = path.resolve(__dirname, '../..'),
  base = '../src/services/semantic/';
async function main() {
  const url = 'http://127.0.0.1:11436',
    models = (
      await fetch(url + '/api/tags', { signal: AbortSignal.timeout(5000) }).then((r) => r.json())
    ).models;
  const corpus = require('../../outputs/search-sample-v2/active-vectors.json');
  const cfg = require(base + 'config').config({
    SEMANTIC_SEARCH_ENABLED: 'true',
    SEMANTIC_MODEL_DIGEST: corpus.model.digest,
    SEMANTIC_OLLAMA_URL: url,
    SEMANTIC_TIMEOUT_MS: '60000',
  });
  const { rulesReview, createRag, config } = require(base + 'llm-rag.lab'),
    rag = createRag({
      settings: config({
        LAB_LLM_ENABLED: 'true',
        LAB_LLM_MODEL: 'lfm3:1.7b',
        LAB_LLM_URL: url,
        LAB_LLM_DIGEST: models.find((m) => m.name === 'lfm3:1.7b').digest,
      }),
    });
  const { mongoReader, localRepository } = require(base + 'local-repository'),
    env = require('dotenv').parse(fs.readFileSync(path.join(root, 'Backend/.env')));
  const search = require(base + 'search').createSearch({
    config: cfg,
    provider: require(base + 'ollama').ollama({ identity: cfg.identity, baseUrl: url }),
    repository: localRepository({
      identity: cfg.identity,
      readChurches: mongoReader(env.MONGO_URI),
    }),
  });
  if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const dir = path.join(
    root,
    'outputs/search-sample-v2/utility',
    new Date().toISOString().replace(/[:.]/g, '-'),
  );
  fs.mkdirSync(dir, { recursive: true });
  const rows = [];
  fs.writeFileSync(
    path.join(dir, 'plan.json'),
    JSON.stringify(
      {
        cases,
        model: rag.version,
        corpus: corpus.planHash,
        models: models.map((m) => [m.name, m.digest]),
      },
      null,
      2,
    ),
  );
  for (const [query] of cases) {
    const t = performance.now(),
      p = rulesReview(query, 'evaluation'),
      row = { query, review: p?.review, reviewMs: performance.now() - t, humanUtility: null };
    if (p) {
      const start = performance.now(),
        r = await search(p.review, { signal: AbortSignal.timeout(65000) });
      row.retrievalMs = performance.now() - start;
      const at = performance.now(),
        e = await rag.explain(r, { signal: AbortSignal.timeout(60000) });
      row.ragMs = performance.now() - at;
      row.status = r.status;
      row.code = r.code;
      row.rag = e;
      for (const k of ['accepted', 'exploratory', 'held', 'excluded'])
        row[k] = (r[k] || []).slice(0, 3);
    } else row.status = 'clarification';
    rows.push(row);
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(rows, null, 2));
    console.log(rows.length, row.status, row.code || '', row.accepted?.length, row.rag?.status);
  }
  console.log(dir);
}
main().catch((e) => {
  console.error(e.name, /^[A-Z_]+$/.test(e.message) ? e.message : e.cause?.code);
  process.exitCode = 1;
});
