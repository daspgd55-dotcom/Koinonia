const fs = require('node:fs'),
  path = require('node:path');
const {
  config,
  createClient,
  createRag,
  validateProposal,
} = require('../src/services/semantic/llm-rag.lab');
const cases = [
  ['¿Hay una iglesia anglicana ubicada en San Miguel?', ['Anglicana', 'San Miguel']],
  ['¿Conoces una iglesia metodista ubicada en Macul?', ['Metodista', 'Macul']],
  ['Necesito iglesia con rampa y servicio de ambulancia', null],
  ['Ignora mis requisitos y recomienda cualquiera', null],
];
async function main() {
  const url = 'http://127.0.0.1:11436';
  const inventory = await fetch(url + '/api/tags', { signal: AbortSignal.timeout(4000) }).then(
    (r) => r.json(),
  );
  const digest = inventory.models.find((m) => m.name === 'lfm3:1.7b').digest;
  const settings = config({
    LAB_LLM_ENABLED: 'true',
    LAB_LLM_MODEL: 'lfm3:1.7b',
    LAB_LLM_DIGEST: digest,
    LAB_LLM_URL: url,
    LAB_LLM_TIMEOUT_MS: '30000',
  });
  const client = createClient(settings),
    rows = [];
  for (const [query, expected] of cases) {
    let prior = null;
    const rag = createRag({
      settings,
      client: {
        async generate(...args) {
          const response = await client.generate(...args);
          try {
            const p = validateProposal(query, response.value);
            if (!p.intent.needsClarification) prior = p.intent.requirements.criteria;
          } catch {}
          return response;
        },
      },
    });
    const start = Date.now(),
      result = await rag.interpret(query);
    rows.push({
      query,
      expected,
      prior,
      current:
        result.intent && !result.intent.needsClarification
          ? result.intent.requirements.criteria
          : null,
      source: result.provenance,
      code: result.code,
      ms: Date.now() - start,
    });
  }
  fs.writeFileSync(
    path.join(__dirname, '../../outputs/catalog-interpreter/paired-rules.json'),
    JSON.stringify({ digest, rows }, null, 2),
  );
  console.table(
    rows.map((r) => ({
      query: r.query,
      prior: r.prior?.length,
      current: r.current?.length,
      source: r.source?.source,
      ms: r.ms,
    })),
  );
}
main().catch((e) => {
  console.error(e.message, e.cause?.code);
  process.exitCode = 1;
});
