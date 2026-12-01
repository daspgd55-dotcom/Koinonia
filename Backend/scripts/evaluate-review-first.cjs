const fs = require('node:fs/promises'),
  path = require('node:path');
const { createApp } = require('./serve-search-lab-v2.cjs');
const { createRag, config } = require('../src/services/semantic/llm-rag.lab');
const cases = require('./fixtures/review-first.json');
async function main() {
  const url = 'http://127.0.0.1:11436',
    tags = await fetch(url + '/api/tags', { signal: AbortSignal.timeout(5000) }).then((r) =>
      r.json(),
    );
  const model = tags.models.find((m) => m.name === 'lfm3:1.7b');
  const rag = createRag({
    settings: config({
      LAB_LLM_ENABLED: 'true',
      LAB_LLM_MODEL: model.name,
      LAB_LLM_DIGEST: model.digest,
      LAB_LLM_URL: url,
      LAB_LLM_TIMEOUT_MS: '30000',
    }),
  });
  const port = 4629,
    server = createApp({ port, rag }).listen(port, '127.0.0.1');
  const post = async (route, body) => {
    const r = await fetch('http://127.0.0.1:' + port + route, {
      method: 'POST',
      headers: { origin: 'http://127.0.0.1:' + port, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error(String(r.status));
    return r.json();
  };
  try {
    const rows = [];
    for (const [query, expected, partial] of cases) {
      const row = { query, expected, partial };
      for (const [key, route] of [
        ['current', '/review-rules'],
        ['previous', '/interpret'],
      ]) {
        const start = performance.now(),
          data = await post(route, { query }),
          validated = await post('/interpret', { query, review: data.review });
        row[key] = {
          ms: Math.round(performance.now() - start),
          review: data.review,
          pending: validated.intent.needsClarification,
          criteria: validated.intent.requirements.criteria,
          trace: data.trace,
          model: data.llm?.status,
        };
      }
      rows.push(row);
      await fs.writeFile(
        path.resolve(__dirname, '../../outputs/catalog-interpreter/review-first.json'),
        JSON.stringify(rows, null, 2),
      );
    }
  } finally {
    server.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
