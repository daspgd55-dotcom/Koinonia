const path = require('node:path'),
  express = require('express'),
  { buildIntent } = require('../src/services/search-intent.lab'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab');
const messages = {
  DISABLED:
    'La búsqueda v2 está desactivada. Puedes revisar la interpretación, pero no consultar la muestra.',
  CORPUS_NOT_GENERATED:
    'La muestra v2 tiene vista previa, pero aún no tiene embeddings generados y revisados.',
  BUSY: 'El laboratorio está ocupado. Espera y vuelve a intentar.',
  TIMEOUT: 'La consulta superó el tiempo disponible. Puedes reintentar sin cambiar tus campos.',
  MODEL_MISMATCH: 'El modelo no coincide con el utilizado en la muestra.',
  CORPUS_VERSION_MISMATCH: 'La muestra requiere revisión por cambios de versión.',
};
function createApp({
  search,
  port = 4601,
  enabled = false,
  simulated = false,
  rag = null,
  systemVersions = null,
}) {
  const app = express(),
    origin = 'http://127.0.0.1:' + port;
  app.use(
    require('helmet')({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }),
  );
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (
      req.headers.host !== '127.0.0.1:' + port ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return res.sendStatus(403);
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  for (const file of ['index.html', 'lab.css', 'lab.js', 'feedback.js'])
    app.get(file === 'index.html' ? '/' : '/' + file, (req, res) =>
      res.sendFile(path.join(__dirname, 'search-lab-ui', file)),
    );
  app.get('/status', (req, res) =>
    res.json({
      mode: 'v2',
      enabled,
      simulated,
      systemVersions,
      llm: { enabled: !!rag?.enabled, version: rag?.version || null },
      note: simulated
        ? 'Simulación local: textos y vectores de prueba; no usa MongoDB ni Ollama.'
        : enabled
          ? 'Muestra v2: visibilidad y hashes se comprueban en cada consulta.'
          : 'Muestra v2 desactivada: interpretación disponible; no se consulta MongoDB ni Ollama.',
    }),
  );
  app.use((req, res, next) =>
    req.method === 'POST' && (req.headers.origin !== origin || !req.is('application/json'))
      ? res.sendStatus(403)
      : next(),
  );
  function parse(body) {
    if (
      !body ||
      Object.keys(body).some((k) => !['query', 'review'].includes(k)) ||
      typeof body.query !== 'string' ||
      !body.query.trim() ||
      body.query.length > 1000
    )
      throw Error();
    const intent = body.review ? buildIntent(body.review) : interpretFreeText(body.query),
      review = body.review || {
        requirementsText: [
          ...intent.evidence.filter((e) => e.kind === 'requirement').map((e) => e.text),
          ...intent.requirements.unresolved,
        ].join('; '),
        interestText: intent.interests.map((i) => i.text).join('\n'),
      };
    return { intent: { ...intent, query: body.query, review }, review };
  }
  app.post('/discovery-description', async (req, res) => {
    const body = req.body;
    if (
      !body ||
      Object.keys(body).length !== 1 ||
      typeof body.query !== 'string' ||
      !body.query.trim() ||
      body.query.length > 1000
    )
      return res.status(400).json({ status: 'reformulate', data: [] });
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const payload = await require('../src/services/discovery-description.lab').discover(
        body.query,
        search,
        controller.signal,
      );
      if (!controller.signal.aborted)
        res
          .status(
            payload.status === 'unavailable'
              ? payload.diagnostic.code === 'BUSY'
                ? 429
                : 503
              : 200,
          )
          .json(payload);
    } catch {
      if (!controller.signal.aborted) res.status(503).json({ status: 'unavailable', data: [] });
    }
  });
  app.post('/review-rules', (req, res) => {
    try {
      const parsed = parse(req.body),
        query = req.body.query;
      const { rulesReview } = require('../src/services/semantic/llm-rag.lab');
      const complete = rulesReview(query, 'rules_first');
      const trace =
        complete?.clauses ||
        require('../src/services/free-search-intent.lab')
          .clauses(query)
          .flatMap((part) => {
            const matched = parsed.intent.evidence.find((e) => e.start === part.start);
            if (matched) return [matched];
            const split = /\s+y\s+/iu.exec(part.text);
            if (split) {
              const prefix = part.text.slice(0, split.index),
                known = rulesReview(prefix, 'prefix');
              if (known?.intent.requirements.criteria.length)
                return [
                  {
                    kind: 'requirement',
                    source: prefix,
                    criteria: known.intent.requirements.criteria,
                  },
                  { kind: 'ambiguous', source: part.text.slice(split.index + split[0].length) },
                ];
            }
            return [{ kind: 'ambiguous', source: part.text }];
          });
      res.json({
        review: complete?.review || parsed.review,
        intent: complete?.intent || parsed.intent,
        trace,
        modelAvailable: !!rag?.enabled,
      });
    } catch {
      res.status(400).json({ error: 'Revisa la consulta.' });
    }
  });
  app.post('/interpret', async (req, res) => {
    let parsed;
    try {
      parsed = parse(req.body);
    } catch {
      return res
        .status(400)
        .json({ error: 'Revisa las condiciones e intereses; máximo 1000 caracteres por campo.' });
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const llm =
      !req.body.review && rag
        ? await rag.interpret(req.body.query, { signal: controller.signal })
        : null;
    res.json({
      ...parsed,
      clarifications: (parsed.intent.requirements.unresolved || [])
        .map((text) => ({
          text,
          hint: require('../src/services/doctrine-diagnostic.lab').clarify(text),
        }))
        .filter((item) => item.hint),
      ...(llm ? { llm } : {}),
    });
  });
  app.post('/query', async (req, res) => {
    let parsed;
    try {
      parsed = parse(req.body);
    } catch {
      return res.status(400).json({ error: 'Revisa los campos antes de consultar.' });
    }
    const at = Date.now(),
      controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const r = await search(parsed.review, { signal: controller.signal });
      if (r.status === 'unavailable')
        return res.status(r.code === 'BUSY' ? 429 : 503).json({
          code: r.code,
          error:
            (messages[r.code] ||
              'La búsqueda no está disponible. Comprueba el servicio local y vuelve a intentar.') +
            ' Conservamos tus campos y todas tus condiciones.',
        });
      const retrievalMs = Date.now() - at,
        ragResult = rag ? await rag.explain(r, { signal: controller.signal }) : null;
      const intent = { ...r.intent, query: req.body.query, review: parsed.review };
      res.json({
        ...r,
        intent,
        ...(ragResult ? { rag: ragResult } : {}),
        retrievalMs,
        accepted: r.accepted || [],
        held: r.held || [],
        mode: intent.interests.length ? 'interest' : 'full',
        text: intent.retrievalText,
        checkedAt: new Date().toISOString(),
        elapsedMs: Date.now() - at,
        excludedFragments: r.excludedDocuments || 0,
        provenance: { ...r.provenance, namespace: r.namespace, simulated, systemVersions },
        notice: simulated
          ? 'Resultados simulados para verificar la interfaz.'
          : 'La evidencia textual no garantiza servicios ni utilidad humana.',
      });
    } catch {
      res.status(503).json({ error: 'Servicio local no disponible. Conservamos tus campos.' });
    }
  });
  app.use((err, req, res, next) => res.status(400).json({ error: 'Solicitud inválida.' }));
  return app;
}
async function start() {
  if (process.env.NODE_ENV === 'production') throw Error('LOCAL_ONLY');
  const { config } = require('../src/services/semantic/config'),
    { createSearch } = require('../src/services/semantic/search'),
    { ollama } = require('../src/services/semantic/ollama'),
    { localRepository, mongoReader } = require('../src/services/semantic/local-repository');
  const settings = config();
  let repository, provider;
  if (settings.enabled) {
    const fs = require('node:fs/promises'),
      env = require('dotenv').parse(await fs.readFile(path.join(__dirname, '../.env'), 'utf8'));
    repository = localRepository({
      identity: settings.identity,
      readChurches: mongoReader(env.MONGO_URI),
    });
    provider = ollama({ identity: settings.identity, baseUrl: settings.baseUrl });
  }
  createApp({
    systemVersions: require('./search-lab-versions.cjs').versions(),
    enabled: settings.enabled,
    search: createSearch({ config: settings, provider, repository }),
    rag: require('../src/services/semantic/llm-rag.lab').createRag(),
  }).listen(4601, '127.0.0.1', () => console.log('Laboratorio v2: http://127.0.0.1:4601'));
}
module.exports = { createApp, start };
if (require.main === module)
  start().catch(() => {
    console.error('LOCAL_V2_START_FAILED');
    process.exitCode = 1;
  });
