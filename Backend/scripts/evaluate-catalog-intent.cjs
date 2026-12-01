const fs = require('node:fs'),
  path = require('node:path'),
  { hash } = require('../src/services/semantic/contracts');
const { createRag, config } = require('../src/services/semantic/llm-rag.lab'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab');
const cases = require('./fixtures/catalog-intent-split.json');
async function main() {
  const [label, split] = process.argv.slice(2);
  if (!['before', 'after'].includes(label) || !['ajuste', 'final', 'reserva2'].includes(split))
    throw Error('argumentos');
  const url = 'http://127.0.0.1:11436',
    tags = await fetch(url + '/api/tags', { signal: AbortSignal.timeout(4000) }).then((r) =>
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
  const dir = path.resolve(__dirname, '../../outputs/catalog-interpreter');
  fs.mkdirSync(dir, { recursive: true });
  const rows = [],
    report = {
      fixtureHash: hash(cases),
      serviceHash: hash(
        fs.readFileSync(require.resolve('../src/services/semantic/llm-rag.lab'), 'utf8'),
      ),
      inventory: tags.models.map(({ name, digest }) => ({ name, digest })),
      rows,
    };
  for (const [, query, expected, interest] of cases.filter((c) => c[0] === split)) {
    const began = Date.now(),
      r = await rag.interpret(query);
    const plan = r.intent,
      actual = plan && !plan.needsClarification ? plan.requirements.criteria : null;
    rows.push({
      query,
      expected,
      interest,
      actual,
      actualInterest: plan?.interests.map((i) => i.text),
      code: r.code,
      status: r.status,
      ms: Date.now() - began,
      rules: interpretFreeText(query).requirements,
    });
    fs.writeFileSync(
      path.join(dir, label + '-' + split + '.json'),
      JSON.stringify(report, null, 2),
    );
  }
  console.log(label, split, rows.length);
}
main().catch((e) => {
  console.error(e.name, e.cause?.code || e.code);
  process.exitCode = 1;
});
