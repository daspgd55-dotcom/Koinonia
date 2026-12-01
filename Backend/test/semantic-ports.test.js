const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { namespace, limiter } = require('../src/services/semantic/contracts'),
  { config } = require('../src/services/semantic/config'),
  { ollama } = require('../src/services/semantic/ollama'),
  { createSearch } = require('../src/services/semantic/search'),
  { prepareChurch } = require('../src/services/church-embedding-document.lab');
const id = {
  provider: 'fake',
  model: 'test',
  revision: 'r1',
  dimensions: 2,
  formatVersion: 'test-v1',
  documentVersion: 'church-public-text-v1',
};
const church = {
  _id: 'test-church',
  active: true,
  metadata: { dataStatus: 'published' },
  identification: { name: 'Prueba', description: 'Ayuda social' },
  location: { commune: 'Ñuñoa' },
};
const items = prepareChurch(church).map((d) => ({ ...d, embedding: [1, 0] })),
  review = { requirementsText: 'Necesito una iglesia en Ñuñoa', interestText: 'ayuda social' };
function setup(overrides = {}) {
  let calls = 0;
  const provider = {
      identity: id,
      embed: async () => {
        calls++;
        return { identity: id, vectors: [[1, 0]] };
      },
    },
    repository = { load: async () => ({ namespace: namespace(id), churches: [church], items }) };
  return {
    search: createSearch({
      config: { enabled: true, identity: id, timeoutMs: 500, concurrency: 1 },
      provider,
      repository,
      ...overrides,
    }),
    calls: () => calls,
  };
}
test('desactivado por defecto y configuración inválida no se ignora', () => {
  assert.equal(config({}).enabled, false);
  assert.throws(() => config({ SEMANTIC_SEARCH_ENABLED: 'yes' }));
  assert.throws(() => config({ SEMANTIC_SEARCH_ENABLED: 'true', SEMANTIC_PROVIDER: 'remote' }));
  assert.throws(() =>
    config({ SEMANTIC_SEARCH_ENABLED: 'true', SEMANTIC_OLLAMA_URL: 'https://remote.example' }),
  );
});
test('namespace aísla modelo, revisión, proveedor, dimensiones y formatos', () => {
  for (const k of Object.keys(id)) {
    const other = { ...id, [k]: k === 'dimensions' ? 3 : id[k] + 'x' };
    assert.notEqual(namespace(id), namespace(other));
  }
});
test('apagado no invoca servicios y conserva revisión', async () => {
  const x = setup({ config: { enabled: false } }),
    r = await x.search(review);
  assert.equal(r.code, 'DISABLED');
  assert.equal(r.fallback.allowed, false);
  assert.deepEqual(r.review, review);
  assert.equal(x.calls(), 0);
});
test('condición desconocida bloquea antes del proveedor', async () => {
  const x = setup(),
    r = await x.search({ requirementsText: 'Necesito teletransportación', interestText: 'ayuda' });
  assert.equal(r.status, 'needs_clarification');
  assert.equal(x.calls(), 0);
});
test('éxito con evidencia y condición independiente', async () => {
  const x = setup(),
    r = await x.search(review);
  assert.equal(r.status, 'available');
  assert.equal(r.accepted.length, 1);
  assert.equal(r.accepted[0].validation.status, 'satisfied');
  assert.equal(r.accepted[0].topicEvidence.status, 'textual_support');
});
test('comuna incompatible no llama embeddings', async () => {
  const x = setup(),
    r = await x.search({ ...review, requirementsText: 'Necesito una iglesia en Macul' });
  assert.equal(x.calls(), 0);
  assert.equal(r.accepted.length, 0);
  assert.equal(r.held[0].validation.status, 'not_satisfied');
});
test('falta evidencia no se trata como incumplimiento', async () => {
  const r = await setup().search({ ...review, requirementsText: 'Necesito una iglesia con rampa' });
  assert.equal(r.held[0].validation.status, 'unknown');
});
test('interés sin apoyo permite abstención', async () => {
  const r = await setup().search({ ...review, interestText: 'atención neurológica gratuita' });
  assert.equal(r.accepted.length, 0);
  assert.equal(r.exploratory.length, 1);
});
test('borradores y texto modificado quedan fuera', async () => {
  for (const c of [
    { ...church, active: false },
    { ...church, mergedInto: 'other' },
    { ...church, metadata: { dataStatus: 'draft' } },
    { ...church, identification: { ...church.identification, description: 'Texto nuevo' } },
  ]) {
    const x = setup({
        repository: {
          load: async () => ({
            namespace: namespace(id),
            churches: [c],
            items: items.filter((d) => d.source.field === 'identification.description'),
          }),
        },
      }),
      r = await x.search(review);
    assert.equal(r.accepted.length, 0);
    assert.equal(x.calls(), 0);
  }
});
test('corpus incompatible se rechaza', async () => {
  const r = await setup({
    repository: { load: async () => ({ namespace: 'other', churches: [church], items }) },
  }).search(review);
  assert.equal(r.code, 'CORPUS_MISMATCH');
});
test('respuesta inválida y versión cambiada no filtran detalles', async () => {
  for (const response of [
    { identity: id, vectors: [[NaN, 0]] },
    { identity: { ...id, revision: 'new' }, vectors: [[1, 0]] },
  ]) {
    const r = await setup({ provider: { identity: id, embed: async () => response } }).search(
      review,
    );
    assert.equal(r.status, 'unavailable');
    assert.equal(r.fallback.allowed, false);
  }
});
test('error interno saneado', async () => {
  const r = await setup({
    repository: {
      load: async () => {
        throw Error('secret credential');
      },
    },
  }).search(review);
  assert.equal(r.code, 'UNAVAILABLE');
  assert.ok(!JSON.stringify(r).includes('secret'));
});
test('timeout conserva plaza hasta que termina trabajo no cooperativo', async () => {
  const run = limiter({ timeoutMs: 10, concurrency: 1 });
  let finish;
  const first = run(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await assert.rejects(first, { code: 'TIMEOUT' });
  await assert.rejects(
    run(() => 1),
    { code: 'BUSY' },
  );
  finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await run(() => 2), 2);
});
test('cancelación antes y durante operación', async () => {
  const run = limiter({ timeoutMs: 100, concurrency: 1 }),
    c = new AbortController();
  c.abort();
  await assert.rejects(
    run(() => 1, c.signal),
    { code: 'CANCELLED' },
  );
  const d = new AbortController(),
    p = run(
      (signal) => new Promise((resolve) => signal.addEventListener('abort', resolve)),
      d.signal,
    );
  await new Promise((resolve) => setImmediate(resolve));
  d.abort();
  await assert.rejects(p, { code: 'CANCELLED' });
});
const localId = {
  ...id,
  provider: 'ollama',
  model: 'embeddinggemma:latest',
  dimensions: 768,
  formatVersion: 'embeddinggemma-retrieval-v1',
};
test('Ollama simulado usa prefijo y comprueba digest antes/después', async () => {
  const requests = [],
    p = ollama({
      identity: localId,
      fetchImpl: async (url, options) => {
        requests.push({ url: String(url), ...options });
        return new Response(
          JSON.stringify(
            String(url).endsWith('/api/tags')
              ? { models: [{ name: localId.model, digest: 'r1' }] }
              : { model: localId.model, embeddings: [Array(768).fill(1)] },
          ),
        );
      },
    });
  const r = await p.embed({
    items: [{ text: 'Ayuda' }],
    kind: 'query',
    signal: new AbortController().signal,
  });
  assert.equal(r.vectors.length, 1);
  assert.equal(requests.length, 3);
  assert.equal(JSON.parse(requests[1].body).input[0], 'task: search result | query: Ayuda');
  assert.equal(requests[1].redirect, 'error');
});
test('Ollama simulado rechaza HTTP y JSON inválido', async () => {
  for (const response of [new Response('', { status: 429 }), new Response('invalid')]) {
    const p = ollama({ identity: localId, fetchImpl: async () => response });
    await assert.rejects(p.embed({ items: [{ text: 'a' }], kind: 'query' }));
  }
});
test('campo oculto retira evidencia derivada', async () => {
  const c = { ...church, doctrine: { soteriology: 'Declaración privada' } },
    docs = prepareChurch(c)
      .filter((d) => d.source.field === 'doctrine.soteriology')
      .map((d) => ({ ...d, embedding: [1, 0] }));
  const r = await setup({
    repository: {
      load: async () => ({
        namespace: namespace(id),
        churches: [{ ...c, privateFields: { soteriology: true } }],
        items: docs,
      }),
    },
  }).search(review);
  assert.equal(r.accepted.length, 0);
  assert.equal(r.excludedDocuments, 1);
});
test('fachada desactivada no necesita red ni repositorio', async () => {
  const search = require('../src/services/semantic').createSemanticSearch({ env: {} });
  assert.equal((await search(review)).code, 'DISABLED');
});
test('plazo global incluye repositorio lento', async () => {
  const x = setup({
    config: { enabled: true, identity: id, timeoutMs: 10, concurrency: 1 },
    repository: { load: () => new Promise(() => {}) },
  });
  assert.equal((await x.search(review)).code, 'TIMEOUT');
  assert.equal((await x.search(review)).code, 'BUSY');
  assert.equal(x.calls(), 0);
});
