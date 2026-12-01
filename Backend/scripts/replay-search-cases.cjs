const { fs, path, z, root, sha, read, canonical, versions } = require('./search-diagnostics.cjs');
const { interpretFreeText } = require('../src/services/free-search-intent.lab'),
  { validate } = require('../src/services/search-requirements.lab');
const expected = z
  .object({
    kind: z.enum(['required', 'descriptive', 'mixed', 'unresolved']),
    needsClarification: z.boolean(),
    criteria: z.array(z.unknown()),
    interests: z.array(z.string()),
  })
  .strict();
async function liveQuery(query) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch('http://127.0.0.1:4600/query', {
      method: 'POST',
      redirect: 'error',
      headers: { Origin: 'http://127.0.0.1:4600', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(240000),
    });
    if (response.status === 429) {
      await new Promise((r) => setTimeout(r, 2100));
      continue;
    }
    if (!response.ok) throw Error('LOCAL_HTTP_' + response.status);
    return response.json();
  }
  throw Error('LOCAL_BUSY');
}
async function main() {
  const args = process.argv.slice(2),
    file = args.shift();
  if (!file) throw Error('USE_CASES_PATH');
  let live = false,
    previousFile = null;
  while (args.length) {
    const flag = args.shift();
    if (flag === '--live') live = true;
    else if (flag === '--compare' && args.length) previousFile = args.shift();
    else throw Error('INVALID_ARGUMENT');
  }
  const suite = await read(file);
  if (
    suite.schema !== 'koinonia-search-replay-v1' ||
    !Array.isArray(suite.cases) ||
    suite.cases.length > 100
  )
    throw Error('INVALID_SUITE');
  const caseSchema = z.object({
    id: z.string().min(1),
    query: z.string().min(1).max(1000),
    expectation: z.object({
      status: z.enum(['pending_review', 'reviewed']),
      value: expected.nullable(),
    }),
    recordedInterpretations: z.array(expected),
    judgments: z.array(
      z
        .object({
          mode: z.enum(['full', 'interest']),
          kind: z.string(),
          churchId: z.string().nullable(),
          field: z.string().nullable(),
          rating: z.string().nullable(),
        })
        .passthrough(),
    ),
  });
  const cases = suite.cases.map((c) => caseSchema.parse(c));
  if (new Set(cases.map((c) => c.id)).size !== cases.length) throw Error('DUPLICATE_CASE');
  for (const c of cases) {
    if (c.expectation.status === 'reviewed' && !c.expectation.value)
      throw Error('MISSING_EXPECTATION');
    if (c.expectation.value) validate({ criteria: c.expectation.value.criteria, unresolved: [] });
  }
  const previous = previousFile ? await read(previousFile) : null;
  if (previous && previous.schema !== 'koinonia-search-replay-report-v1')
    throw Error('INVALID_PREVIOUS_REPORT');
  const rows = [];
  for (const c of cases) {
    const expectationHash = sha(JSON.stringify(c.expectation)),
      queryHash = sha(c.query);
    let output,
      error = null;
    try {
      output = live ? await liveQuery(c.query) : { intent: interpretFreeText(c.query) };
    } catch (e) {
      error = e.message?.startsWith('LOCAL_') ? e.message : 'REPLAY_FAILED';
    }
    const actual = output ? canonical(output.intent) : null,
      target = c.expectation.value
        ? canonical({
            kind: c.expectation.value.kind,
            needsClarification: c.expectation.value.needsClarification,
            requirements: { criteria: c.expectation.value.criteria },
            interests: c.expectation.value.interests.map((text) => ({ text })),
          })
        : null;
    const status = error
      ? 'error'
      : c.expectation.status === 'reviewed'
        ? JSON.stringify(actual) === JSON.stringify(target)
          ? 'pass'
          : 'fail'
        : 'unreviewed';
    const old = previous?.rows?.find(
        (r) => r.id === c.id && r.queryHash === queryHash && r.expectationHash === expectationHash,
      ),
      comparable =
        old && ['pass', 'fail'].includes(old.status) && ['pass', 'fail'].includes(status);
    const comparison = comparable
      ? old.status === status
        ? 'unchanged'
        : status === 'pass'
          ? 'improved'
          : 'regressed'
      : old
        ? JSON.stringify(old.actual) === JSON.stringify(actual)
          ? 'unchanged_unreviewed'
          : 'changed_unreviewed'
        : 'not_comparable';
    const observations =
      live && output
        ? c.judgments
            .filter((j) => j.kind === 'result')
            .map((j) => {
              const variant = output.variants?.find((v) => v.mode === j.mode),
                list = variant
                  ? [...variant.accepted, ...variant.held, ...(variant.exploratory || [])]
                  : [],
                match = list.find((r) => r.churchId === j.churchId);
              return {
                ...j,
                currentGroup: variant?.accepted.some((r) => r.churchId === j.churchId)
                  ? 'accepted'
                  : variant?.exploratory?.some((r) => r.churchId === j.churchId)
                    ? 'exploratory'
                    : match
                      ? 'held'
                      : 'absent',
                currentField: match?.field || null,
                currentScore: match?.score ?? null,
                acceptedRank: variant
                  ? variant.accepted.findIndex((r) => r.churchId === j.churchId) + 1
                  : null,
                fragmentChanged:
                  !!match && (j.field !== match.field || j.fragment !== match.fragment),
                note: 'Cambio observado, no mejora automática: juicio histórico ligado al fragmento anterior.',
              };
            })
        : [];
    rows.push({
      id: c.id,
      query: c.query,
      queryHash,
      expectationHash,
      status,
      comparison,
      error,
      actual,
      recordedInterpretationChanged: actual
        ? !c.recordedInterpretations.some(
            (b) =>
              JSON.stringify(
                canonical({
                  kind: b.kind,
                  needsClarification: b.needsClarification,
                  requirements: { criteria: b.criteria },
                  interests: b.interests.map((text) => ({ text })),
                }),
              ) === JSON.stringify(actual),
          )
        : null,
      observations,
      response: live ? output : undefined,
    });
    console.log(JSON.stringify({ case: c.id, status, comparison }));
  }
  const report = {
    schema: 'koinonia-search-replay-report-v1',
    createdAt: new Date().toISOString(),
    mode: live ? 'local-http' : 'offline-interpretation',
    suiteHash: sha(JSON.stringify(suite)),
    versions: await versions(),
    summary: {
      cases: rows.length,
      pass: rows.filter((r) => r.status === 'pass').length,
      fail: rows.filter((r) => r.status === 'fail').length,
      unreviewed: rows.filter((r) => r.status === 'unreviewed').length,
      errors: rows.filter((r) => r.status === 'error').length,
      improved: rows.filter((r) => r.comparison === 'improved').length,
      regressed: rows.filter((r) => r.comparison === 'regressed').length,
    },
    rows,
  };
  const dir = path.join(root, 'outputs/search-diagnostics/runs');
  await fs.mkdir(dir, { recursive: true });
  const name = 'replay-' + report.createdAt.replace(/[:.]/g, '-');
  await fs.writeFile(path.join(dir, name + '.json'), JSON.stringify(report, null, 2) + '\n');
  await fs.writeFile(
    path.join(dir, name + '.md'),
    '# Reproducción de consultas\n\nModo: ' +
      report.mode +
      '\n\n' +
      JSON.stringify(report.summary) +
      '\n\n' +
      rows
        .map(
          (r) =>
            '## ' +
            r.query +
            '\n\n' +
            r.status +
            ' · ' +
            r.comparison +
            '\n\n' +
            (r.error || JSON.stringify(r.actual)),
        )
        .join('\n\n'),
  );
  console.log(JSON.stringify({ summary: report.summary, file: path.join(dir, name + '.json') }));
  if (report.summary.fail || report.summary.errors) process.exitCode = 1;
}
main().catch((e) => {
  console.error(e instanceof z.ZodError ? 'INVALID_CASE_SCHEMA' : e.code || e.message);
  process.exitCode = 1;
});
