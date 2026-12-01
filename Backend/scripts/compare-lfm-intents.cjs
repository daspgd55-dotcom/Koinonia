const { fs, path, root, sha, canonical, versions, z } = require('./search-diagnostics.cjs'),
  { schema, SYSTEM, parseProposal } = require('../src/services/qwen-intent-shadow.lab'),
  { catalog } = require('../src/services/requirement-interpretation.lab'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab');
const cases = require('./fixtures/lfm-intent-cases.cjs'),
  MODEL = 'lfm3:1.7b',
  ORIGIN = 'http://127.0.0.1:11435',
  PER_CASE_MS = 45000,
  BATCH_MS = 300000;
const normalize = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  stable = (cs) =>
    JSON.stringify(
      cs
        .map((c) =>
          JSON.stringify({
            ...c,
            ...(Array.isArray(c.value) ? { value: [...c.value].sort() } : {}),
          }),
        )
        .sort(),
    );
function judge(actual, expected) {
  if (!actual) return false;
  if (expected.needsClarification) return actual.needsClarification;
  return (
    !actual.needsClarification &&
    actual.kind === expected.kind &&
    stable(actual.requirements.criteria) === stable(expected.criteria) &&
    actual.interests.length === expected.interests.length &&
    expected.interests.every((t) =>
      actual.interests.some((i) => normalize(i.text).includes(normalize(t))),
    )
  );
}
async function request(route, body, timeout) {
  const r = await fetch(ORIGIN + route, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
    headers: body ? { 'Content-Type': 'application/json' } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw Error('HTTP_' + r.status);
  const chunks = [];
  let bytes = 0;
  for await (const c of r.body) {
    bytes += c.length;
    if (bytes > 65536) throw Error('RESPONSE_TOO_LARGE');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function info(timeout) {
  const r = await request('/api/tags', null, timeout),
    m = r.models?.find((m) => m.name === MODEL);
  if (!m?.digest) throw Error('LFM_NOT_INSTALLED');
  return { model: MODEL, digest: m.digest };
}
async function main() {
  if (process.argv.length > 2) throw Error('NO_ARGUMENTS_EXPECTED');
  const start = Date.now(),
    deadline = start + BATCH_MS,
    model = await info(10000),
    dir = path.join(root, 'outputs/search-diagnostics/lfm-shadow');
  await fs.mkdir(dir, { recursive: true });
  const at = new Date().toISOString(),
    stamp = at.replace(/[:.]/g, '-'),
    file = path.join(dir, 'comparison-' + stamp + '.json'),
    prompt = SYSTEM + '\nCatálogo: ' + JSON.stringify(catalog()),
    format = z.toJSONSchema(schema);
  const report = {
    createdAt: at,
    model,
    applied: false,
    limits: {
      perCaseMs: PER_CASE_MS,
      batchMs: BATCH_MS,
      numPredict: 512,
      numCtx: 4096,
      think: false,
    },
    fixtureHash: sha(JSON.stringify(cases)),
    promptHash: sha(prompt),
    schemaHash: sha(JSON.stringify(format)),
    runnerHash: sha(await fs.readFile(__filename, 'utf8')),
    versions: await versions(),
    cases,
    status: 'running',
    rows: [],
  };
  await fs.writeFile(file, JSON.stringify(report, null, 2) + '\n');
  for (const c of cases) {
    const rules = interpretFreeText(c.text),
      remaining = deadline - Date.now();
    if (remaining <= 0) {
      report.rows.push({
        id: c.id,
        query: c.text,
        expected: c.expected,
        rules,
        status: 'skipped_batch_deadline',
      });
      continue;
    }
    const caseStart = Date.now();
    let modelResult;
    try {
      const output = await request(
        '/api/chat',
        {
          model: MODEL,
          think: false,
          stream: false,
          format,
          keep_alive: '5m',
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: JSON.stringify({ query: c.text }) },
          ],
          options: {
            num_gpu: 0,
            num_ctx: 4096,
            num_predict: 512,
            temperature: 0.1,
            top_k: 50,
            repeat_penalty: 1.1,
            seed: 42,
          },
        },
        Math.min(PER_CASE_MS, remaining),
      );
      const raw = output.message?.content || '',
        metrics = {
          elapsedMs: Date.now() - caseStart,
          outputTokens: output.eval_count,
          doneReason: output.done_reason,
          thinkingCharacters: output.message?.thinking?.length || 0,
        };
      if (!output.done || output.done_reason !== 'stop')
        modelResult = { accepted: false, error: 'INCOMPLETE_OUTPUT', raw, metrics };
      else {
        try {
          modelResult = { accepted: true, proposal: parseProposal(raw, c.text), raw, metrics };
        } catch (e) {
          modelResult = {
            accepted: false,
            error:
              e instanceof z.ZodError
                ? 'INVALID_SCHEMA'
                : e instanceof SyntaxError
                  ? 'INVALID_JSON'
                  : e.message,
            raw,
            metrics,
          };
        }
      }
    } catch (e) {
      modelResult = {
        accepted: false,
        error:
          e.name === 'TimeoutError'
            ? 'TIMEOUT'
            : /^HTTP_/.test(e.message)
              ? e.message
              : 'MODEL_REQUEST_FAILED',
        metrics: { elapsedMs: Date.now() - caseStart },
      };
    }
    const row = {
      id: c.id,
      query: c.text,
      expected: c.expected,
      rules,
      modelResult,
      status: 'evaluated',
      rulesCorrect: judge(rules, c.expected),
      lfmCorrect: judge(modelResult.proposal, c.expected),
      disagreement:
        !modelResult.proposal ||
        JSON.stringify(canonical(rules)) !== JSON.stringify(canonical(modelResult.proposal)),
    };
    report.rows.push(row);
    await fs.writeFile(file, JSON.stringify(report, null, 2) + '\n');
    console.log(
      JSON.stringify({
        case: c.id,
        rules: row.rulesCorrect,
        lfm: row.lfmCorrect,
        valid: modelResult.accepted,
        error: modelResult.error,
        ms: modelResult.metrics.elapsedMs,
      }),
    );
  }
  try {
    report.modelStable =
      (await info(Math.max(1, Math.min(10000, deadline - Date.now())))).digest === model.digest;
  } catch {
    report.modelStable = null;
  }
  const done = report.rows.filter((r) => r.status === 'evaluated');
  report.elapsedMs = Date.now() - start;
  report.summary = {
    planned: cases.length,
    evaluated: done.length,
    skipped: cases.length - done.length,
    rulesCorrect: done.filter((r) => r.rulesCorrect).length,
    lfmCorrect: done.filter((r) => r.lfmCorrect).length,
    validProposals: done.filter((r) => r.modelResult.accepted).length,
    timeouts: done.filter((r) => r.modelResult.error === 'TIMEOUT').length,
    gains: done.filter((r) => !r.rulesCorrect && r.lfmCorrect).length,
    regressions: done.filter((r) => r.rulesCorrect && !r.lfmCorrect).length,
  };
  report.status =
    report.modelStable === false
      ? 'invalid_model_changed'
      : report.summary.skipped || report.modelStable === null
        ? 'incomplete'
        : 'complete';
  await fs.writeFile(file, JSON.stringify(report, null, 2) + '\n');
  await fs.writeFile(
    path.join(dir, 'comparison-' + stamp + '.md'),
    '# LFM3 frente a reglas: casos nuevos\n\n' +
      JSON.stringify(report.summary) +
      '\n\nPropuestas no aplicadas; conjunto sintético, no evaluación independiente de usuarios. JSON válido no garantiza significado correcto.\n\n' +
      report.rows
        .map(
          (r) =>
            '## ' +
            r.id +
            '\n\n' +
            r.query +
            '\n\nReglas: ' +
            r.rulesCorrect +
            ' · LFM: ' +
            r.lfmCorrect +
            '\n\n' +
            JSON.stringify(
              r.modelResult?.proposal || { error: r.modelResult?.error, status: r.status },
            ),
        )
        .join('\n\n'),
  );
  console.log(JSON.stringify({ summary: report.summary, modelStable: report.modelStable, file }));
  if (report.status !== 'complete') process.exitCode = 1;
}
main().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
