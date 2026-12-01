// Reproduce resultados históricos: Ollama real, sin MongoDB ni embeddings nuevos.
const fs = require('node:fs'),
  path = require('node:path'),
  { hash } = require('../src/services/semantic/contracts'),
  { config, createRag } = require('../src/services/semantic/llm-rag.lab');
async function main() {
  const settings = config();
  if (!settings.enabled) throw Error('LLM_NOT_ENABLED');
  const rag = createRag({ settings }),
    root = path.resolve(__dirname, '../..'),
    source = path.join(
      root,
      'outputs/search-sample-v2/rag-independent/2026-11-29T04-35-54-916Z/results.json',
    ),
    raw = fs.readFileSync(source, 'utf8'),
    previous = JSON.parse(raw),
    cases = previous.rows
      .filter((r) => ['f01', 'f02', 'f06'].includes(r.id))
      .map((r) => ({ id: r.id, query: r.query, run: r.reviewedRun || r.baselineRun })),
    dir = path.join(
      root,
      'outputs/search-sample-v2/rag-brevity',
      new Date().toISOString().replace(/[:.]/g, '-'),
    );
  fs.mkdirSync(dir, { recursive: true });
  const report = {
    sourceHash: hash(raw),
    serviceHash: hash(
      fs.readFileSync(path.join(root, 'Backend/src/services/semantic/llm-rag.lab.js'), 'utf8'),
    ),
    model: { name: settings.model, digest: settings.digest },
    policy:
      'Reevaluación de tres casos de ajuste conocidos sobre recuperación histórica; no revalida visibilidad actual ni utilidad humana.',
    expectations: cases.map((c) => ({
      id: c.id,
      maxQuoteCharacters: 160,
      maxOnePerChurch: true,
      literalQuotes: true,
      abstentionAllowed: true,
    })),
    rows: [],
  };
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(report, null, 2));
  for (const c of cases) {
    const started = Date.now(),
      after = await rag.explain(c.run.retrieval, { signal: AbortSignal.timeout(60000) }),
      row = {
        id: c.id,
        query: c.query,
        before: c.run.explanation,
        beforeMs: c.run.explanationMs,
        after,
        afterMs: Date.now() - started,
      };
    report.rows.push(row);
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(report, null, 2));
    console.log(
      JSON.stringify({
        id: c.id,
        before: c.run.explanation.status,
        after: after.status,
        code: after.code,
        ms: row.afterMs,
        quotes: after.explanations?.map((e) => e.references[0].quote),
      }),
    );
  }
  console.log(dir);
}
main().catch((e) => {
  console.error(e.code || e.name);
  process.exitCode = 1;
});
