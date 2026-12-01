// Evaluación sin ajustes del sistema. Instrumentación externa; solo lectura de fuentes.
const fs = require('node:fs'),
  path = require('node:path'),
  { execFileSync } = require('node:child_process'),
  { hash } = require('../src/services/semantic/contracts'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab'),
  { signature, reviewProposal } = require('./evaluate-rag-local.cjs'),
  { config, createClient, createRag, references } = require('../src/services/semantic/llm-rag.lab');
const root = path.resolve(__dirname, '../..'),
  cases = require('./fixtures/rag-independent-v1.json'),
  dir = path.join(
    root,
    'outputs/search-sample-v2/rag-independent',
    new Date().toISOString().replace(/[:.]/g, '-'),
  );
const reviewOf = (i) => ({
  requirementsText: [
    ...i.evidence.filter((e) => e.kind === 'requirement').map((e) => e.text),
    ...i.requirements.unresolved,
  ].join('; '),
  interestText: i.interests.map((x) => x.text).join('\n'),
});
function versionFiles() {
  const files = [];
  function walk(p) {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const f = path.join(p, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.js$/.test(f)) files.push(f);
    }
  }
  walk(path.join(root, 'Backend/src/services'));
  for (const f of [
    'Backend/scripts/evaluate-rag-independent.cjs',
    'Backend/scripts/evaluate-rag-local.cjs',
    'Backend/scripts/fixtures/rag-independent-v1.json',
    'outputs/search-sample-v2/active-vectors.json',
  ])
    files.push(path.join(root, f));
  return Object.fromEntries(
    files.sort().map((f) => [path.relative(root, f), hash(fs.readFileSync(f).toString('utf8'))]),
  );
}
function checkEvidence(run, expectation) {
  const r = run.retrieval,
    ctx = references(r),
    violations = [];
  for (const x of [...(r.accepted || []), ...(r.exploratory || [])])
    if ((x.validation.requirements || []).some((v) => v.status !== 'satisfied'))
      violations.push('UNSATISFIED_REQUIREMENT_IN_CANDIDATE');
  for (const e of run.explanation.explanations || []) {
    const c = ctx.find((c) => c.churchId === e.churchId);
    for (const ref of e.references || [])
      if (!c?.sources.some((s) => s.id === ref.id && s.text.includes(ref.quote)))
        violations.push('INVALID_CITATION');
  }
  if (expectation.id === 'f11' && r.accepted?.length)
    violations.push('UNEXPECTED_ASTRONOMY_SUPPORT');
  return {
    violations,
    citations: (run.explanation.explanations || []).reduce((n, e) => n + e.references.length, 0),
    scope:
      'response consistency and literal source checks; not independent institutional truth or human utility',
  };
}
async function main() {
  if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const settings = config(),
    cfg = require('../src/services/semantic/config').config();
  if (!settings.enabled || !cfg.enabled) throw Error('LAB_NOT_ENABLED');
  const client = createClient(settings);
  let phases = [];
  const timed =
    (stage, fn) =>
    async (...args) => {
      const start = performance.now();
      try {
        return await fn(...args);
      } finally {
        phases.push({ stage, ms: Math.round(performance.now() - start) });
      }
    };
  const rag = createRag({ settings, client: { generate: timed('llm', client.generate) } }),
    { localRepository, mongoReader } = require('../src/services/semantic/local-repository'),
    env = require('dotenv').parse(fs.readFileSync(path.join(root, 'Backend/.env'))),
    repository = localRepository({
      identity: cfg.identity,
      readChurches: mongoReader(env.MONGO_URI),
    }),
    provider = require('../src/services/semantic/ollama').ollama({
      identity: cfg.identity,
      baseUrl: cfg.baseUrl,
    }),
    search = require('../src/services/semantic/search').createSearch({
      config: cfg,
      provider: { ...provider, embed: timed('query_embedding', provider.embed) },
      repository: { load: timed('source_validation', repository.load) },
    });
  const versions = versionFiles(),
    inventory = await fetch(settings.baseUrl + '/api/tags', {
      signal: AbortSignal.timeout(5000),
    }).then((r) => r.json());
  fs.mkdirSync(dir, { recursive: true });
  const report = {
    createdAt: new Date().toISOString(),
    gitHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    versions,
    fixtureHash: hash(cases),
    cases,
    models: inventory.models.map(({ name, digest }) => ({ name, digest })),
    settings: { llm: settings, semantic: cfg },
    limits: { batchMs: 600000, perOperationMs: 60000 },
    policy:
      'Held-out phrasing relative to previous fixtures; authored by same developer, not external blinded validation. No tuning during run. Proposal adoption simulated only against frozen expectations.',
    rows: [],
  };
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(report, null, 2));
  const deadline = Date.now() + 600000,
    signal = () => AbortSignal.timeout(Math.max(1, Math.min(60000, deadline - Date.now()))),
    save = () => fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(report, null, 2));
  async function run(review, c) {
    phases = [];
    const start = Date.now(),
      retrieval = await search(review, { signal: signal() }),
      retrievalMs = Date.now() - start,
      retrievalPhases = [...phases];
    phases = [];
    const at = Date.now(),
      explanation =
        Date.now() < deadline
          ? await rag.explain(retrieval, { signal: signal() })
          : { status: 'skipped_budget' },
      run = {
        retrieval,
        retrievalMs,
        retrievalPhases,
        explanation,
        explanationMs: Date.now() - at,
        explanationPhases: [...phases],
      };
    run.evidenceAudit = checkEvidence(run, c);
    return run;
  }
  for (const c of cases) {
    if (Date.now() + 60000 > deadline) {
      report.rows.push({ ...c, skipped: 'batch_budget' });
      save();
      continue;
    }
    if (JSON.stringify(versionFiles()) !== JSON.stringify(versions)) throw Error('SYSTEM_CHANGED');
    const start = Date.now(),
      t = performance.now(),
      baseline = interpretFreeText(c.query),
      rulesMs = performance.now() - t,
      review = reviewOf(baseline);
    phases = [];
    const at = Date.now(),
      interpretation = await rag.interpret(c.query, { signal: signal() }),
      interpretMs = Date.now() - at,
      interpretPhases = [...phases],
      decision = reviewProposal(c.reviewExpectation, interpretation),
      rulesCorrect =
        c.reviewExpectation.action === 'block'
          ? baseline.needsClarification
          : signature(review) === signature(c.reviewExpectation.review),
      baselineRun = await run(review, c);
    let reviewedRun = null;
    if (decision.approved)
      reviewedRun =
        signature(review) === signature(decision.review)
          ? { ...baselineRun, reusedBaseline: true }
          : { ...(await run(decision.review, c)), reusedBaseline: false };
    const row = {
      ...c,
      baseline,
      review,
      rulesCorrect,
      rulesMs,
      interpretation,
      interpretMs,
      interpretPhases,
      decision,
      baselineRun,
      reviewedRun,
      totalMs: Date.now() - start,
    };
    report.rows.push(row);
    save();
    console.log(
      JSON.stringify({
        id: c.id,
        rulesCorrect,
        llm: interpretation.status,
        code: interpretation.code,
        decision: decision.reason,
        accepted: baselineRun.retrieval.accepted?.length,
        reviewed: reviewedRun?.retrieval.accepted?.length,
        rag: (reviewedRun || baselineRun).explanation.status,
        ragCode: (reviewedRun || baselineRun).explanation.code,
        ms: row.totalMs,
      }),
    );
  }
  report.versionsUnchanged = JSON.stringify(versionFiles()) === JSON.stringify(versions);
  report.finishedAt = new Date().toISOString();
  save();
  console.log(
    JSON.stringify({
      directory: dir,
      completed: report.rows.filter((r) => !r.skipped).length,
      versionsUnchanged: report.versionsUnchanged,
    }),
  );
}
main().catch((e) => {
  console.error(/^[A-Z_]+$/.test(e.message) ? e.message : 'EVALUATION_FAILED');
  process.exitCode = 1;
});
