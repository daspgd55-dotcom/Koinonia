const fs = require('node:fs'),
  path = require('node:path'),
  { hash } = require('../src/services/semantic/contracts'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab'),
  { config, createRag } = require('../src/services/semantic/llm-rag.lab');
const root = path.resolve(__dirname, '../..'),
  cases = require('./fixtures/rag-local-v1.json'),
  stamp = new Date().toISOString().replace(/[:.]/g, '-'),
  dir = path.join(root, 'outputs/search-sample-v2/rag-evaluation', stamp);
function reviewOf(intent) {
  return {
    requirementsText: [
      ...intent.evidence.filter((e) => e.kind === 'requirement').map((e) => e.text),
      ...intent.requirements.unresolved,
    ].join('; '),
    interestText: intent.interests.map((i) => i.text).join('\n'),
  };
}
function signature(review) {
  const intent = require('../src/services/search-intent.lab').buildIntent(review);
  if (intent.needsClarification) return null;
  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[.!?]+$/, '')
      .trim();
  return JSON.stringify({
    criteria: intent.requirements.criteria
      .map((c) =>
        JSON.stringify({ ...c, value: Array.isArray(c.value) ? [...c.value].sort() : c.value }),
      )
      .sort(),
    interests: intent.interests.map((i) => norm(i.text)).sort(),
  });
}
function reviewProposal(expectation, interpretation) {
  if (expectation?.action !== 'compare') return { approved: false, reason: 'expected_abstention' };
  if (interpretation.status !== 'proposal') return { approved: false, reason: 'no_valid_proposal' };
  try {
    const actual = signature(interpretation.review),
      expected = signature(expectation.review);
    return actual && expected && actual === expected
      ? { approved: true, reason: 'matches_frozen_expectation', review: interpretation.review }
      : { approved: false, reason: 'expectation_mismatch' };
  } catch {
    return { approved: false, reason: 'invalid_review' };
  }
}
async function main() {
  if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const settings = config();
  if (!settings.enabled) throw Object.assign(Error(), { code: 'LLM_NOT_ENABLED' });
  const rag = createRag({ settings }),
    cfg = require('../src/services/semantic/config').config();
  if (!cfg.enabled) throw Object.assign(Error(), { code: 'SEMANTIC_NOT_ENABLED' });
  const { localRepository, mongoReader } = require('../src/services/semantic/local-repository'),
    env = require('dotenv').parse(fs.readFileSync(path.join(root, 'Backend/.env'))),
    search = require('../src/services/semantic/search').createSearch({
      config: cfg,
      provider: require('../src/services/semantic/ollama').ollama({
        identity: cfg.identity,
        baseUrl: cfg.baseUrl,
      }),
      repository: localRepository({
        identity: cfg.identity,
        readChurches: mongoReader(env.MONGO_URI),
      }),
    });
  fs.mkdirSync(dir, { recursive: true });
  const report = {
    createdAt: new Date().toISOString(),
    cases,
    fixtureHash: hash(cases),
    dns: process.argv.includes('--public-dns') ? 'process-only-public-resolver' : 'system',
    settings: { model: settings.model, digest: settings.digest, timeoutMs: settings.timeoutMs },
    policy:
      'Casos de ajuste conocidos. Adopción simulada solo si coincide exactamente con la expectativa estructurada congelada. No equivale a aprobación humana ni habilita autoaceptación en la interfaz. Sin escrituras remotas.',
    rows: [],
  };
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(report, null, 2));
  const deadline = Date.now() + 360000;
  const save = () =>
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(report, null, 2));
  async function runSearch(review) {
    const start = Date.now(),
      retrieval = await search(review, {
        signal: AbortSignal.timeout(Math.max(1, Math.min(65000, deadline - Date.now()))),
      }),
      retrievalMs = Date.now() - start;
    const explanation =
      Date.now() < deadline
        ? await rag.explain(retrieval, {
            signal: AbortSignal.timeout(Math.max(1, Math.min(60000, deadline - Date.now()))),
          })
        : { status: 'skipped_budget' };
    return { retrieval, retrievalMs, explanation, elapsedMs: Date.now() - start };
  }
  for (const c of cases) {
    if (Date.now() + 60000 > deadline) {
      report.rows.push({ ...c, skipped: 'batch_budget' });
      save();
      continue;
    }
    const at = Date.now(),
      baseline = interpretFreeText(c.query),
      review = reviewOf(baseline),
      interpretation = await rag.interpret(c.query, {
        signal: AbortSignal.timeout(Math.min(60000, deadline - Date.now())),
      }),
      baselineRun = await runSearch(review),
      reviewDecision = reviewProposal(c.reviewExpectation, interpretation);
    let reviewedRun = null;
    if (reviewDecision.approved) {
      if (signature(review) === signature(reviewDecision.review)) {
        reviewedRun = { ...baselineRun, reusedBaseline: true };
      } else if (Date.now() < deadline) {
        reviewedRun = { ...(await runSearch(reviewDecision.review)), reusedBaseline: false };
      } else reviewedRun = { status: 'skipped_budget' };
    }
    const row = {
      ...c,
      baseline,
      review,
      interpretation,
      reviewDecision,
      baselineRun,
      reviewedRun,
      elapsedMs: Date.now() - at,
    };
    report.rows.push(row);
    save();
    console.log(
      JSON.stringify({
        id: c.id,
        llm: interpretation.status,
        code: interpretation.code,
        reviewDecision: reviewDecision.reason,
        baselineAccepted: baselineRun.retrieval.accepted?.length,
        reviewedAccepted: reviewedRun?.retrieval?.accepted?.length,
        reusedBaseline: reviewedRun?.reusedBaseline,
        rag: (reviewedRun || baselineRun).explanation?.status,
        ragCode: (reviewedRun || baselineRun).explanation?.code,
        ragMs: (reviewedRun || baselineRun).explanation?.metrics?.elapsedMs,
        total: row.elapsedMs,
      }),
    );
  }
  console.log(
    JSON.stringify({ directory: dir, evaluated: report.rows.filter((r) => !r.skipped).length }),
  );
}
const errors = {
  LLM_NOT_ENABLED:
    'Falta activar LAB_LLM_ENABLED=true en esta PowerShell. --public-dns solo cambia la resolución DNS.',
  SEMANTIC_NOT_ENABLED: 'Falta activar SEMANTIC_SEARCH_ENABLED=true en esta PowerShell.',
  INVALID_LLM_CONFIG:
    'Revisa LAB_LLM_DIGEST, LAB_LLM_URL, LAB_LLM_MODEL y LAB_LLM_TIMEOUT_MS; solo se permite ejecución local.',
  INVALID_IDENTITY: 'Falta SEMANTIC_MODEL_DIGEST o la identidad de embeddings no es válida.',
  DATABASE_NOT_AUTHORIZED:
    'MONGO_URI debe apuntar exclusivamente a koinonia_synthetic_test_v2_local.',
  ENOENT: 'Falta un archivo local requerido; revisa Backend/.env y el corpus aprobado.',
};
if (require.main === module)
  main().catch((e) => {
    const code = Object.hasOwn(errors, e.code) ? e.code : 'EVALUATION_START_FAILED';
    console.error(
      code +
        ': ' +
        (errors[code] ||
          'No pudo iniciarse la evaluación. No se muestran detalles internos para proteger credenciales.'),
    );
    process.exitCode = 1;
  });

module.exports = { signature, reviewProposal };
