const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  request = require('supertest'),
  { identity, code, churches, sample } = require('./semantic-v2-fixture.cjs'),
  {
    validateSample,
    localRepository,
    authorize,
  } = require('../src/services/semantic/local-repository'),
  { namespace } = require('../src/services/semantic/contracts'),
  { createApp } = require('../scripts/serve-search-lab-v2.cjs');
test('valida muestra y rechaza identidad/version/hash/duplicados', () => {
  validateSample(sample, identity, code);
  for (const mutate of [
    (s) => (s.model.digest = 'other'),
    (s) => (s.versions.fixture = 'other'),
    (s) => (s.items[0].text = 'changed'),
    (s) => (s.items[0].inputHash = 'bad'),
    (s) => s.items.push(s.items[0]),
    (s) => (s.database = 'production'),
  ]) {
    const s = structuredClone(sample);
    mutate(s);
    assert.throws(() => validateSample(s, identity, code));
  }
});
test('solo copia autorizada', () => {
  authorize('mongodb://localhost/koinonia_synthetic_test_v2_local');
  assert.throws(() => authorize('mongodb://localhost/koinonia_synthetic_test_v2'));
});
test('archivo ausente no lee MongoDB', async () => {
  const repo = localRepository({
    identity,
    readChurches: () => assert.fail(),
    readFile: async () => {
      throw Object.assign(Error(), { code: 'ENOENT' });
    },
    codeVersions: async () => code,
  });
  await assert.rejects(repo.load({ namespace: namespace(identity) }), {
    code: 'CORPUS_NOT_GENERATED',
  });
});
test('repositorio entrega procedencia y relee fuente', async () => {
  let calls = 0;
  const repo = localRepository({
    identity,
    readChurches: async (ids) => {
      calls++;
      assert.equal(ids.length, 2);
      return churches;
    },
    readFile: async () => JSON.stringify(sample),
    codeVersions: async () => code,
  });
  const r = await repo.load({ namespace: namespace(identity) });
  assert.equal(r.provenance.planHash, sample.planHash);
  assert.equal(calls, 1);
});
const post = (app, url, body) =>
  request(app)
    .post(url)
    .set('Host', '127.0.0.1:4601')
    .set('Origin', 'http://127.0.0.1:4601')
    .send(body);
test('HTTP indisponibilidad y saturación preservan campos sin fallback', async () => {
  for (const [code, status] of [
    ['DISABLED', 503],
    ['BUSY', 429],
    ['CORPUS_NOT_GENERATED', 503],
  ]) {
    const app = createApp({ search: async () => ({ status: 'unavailable', code }) });
    const r = await post(app, '/query', {
      query: 'original',
      review: { requirementsText: 'Necesito una iglesia en Ñuñoa', interestText: 'ayuda' },
    });
    assert.equal(r.status, status);
    assert.equal(r.body.code, code);
    assert.match(r.body.error, /Conservamos/);
  }
});
test('HTTP mantiene consulta original/corrección/procedencia', async () => {
  const app = createApp({
      search: async (review) => ({
        status: 'available',
        intent: require('../src/services/search-intent.lab').buildIntent(review),
        accepted: [],
        held: [],
        provenance: { planHash: 'test' },
      }),
    }),
    r = await post(app, '/query', {
      query: 'original',
      review: { requirementsText: 'Necesito una iglesia en Macul', interestText: 'ayuda' },
    });
  assert.equal(r.body.intent.query, 'original');
  assert.match(r.body.intent.review.requirementsText, /Macul/);
  assert.equal(r.body.provenance.planHash, 'test');
});
test('host/origen no autorizados y configuración por body rechazados', async () => {
  const app = createApp({ search: () => assert.fail() });
  assert.equal((await request(app).get('/status')).status, 403);
  assert.equal((await post(app, '/query', { query: 'a', enabled: true })).status, 400);
});
