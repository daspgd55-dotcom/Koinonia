const test = require('node:test'),
  assert = require('node:assert/strict'),
  request = require('supertest');
const { createApp } = require('../scripts/serve-search-lab-v2.cjs');
const { createSearch } = require('../src/services/semantic/search');
const { identity, sample, churches } = require('./semantic-v2-fixture.cjs');
const { namespace } = require('../src/services/semantic/contracts');
const { discover } = require('../src/services/discovery-description.lab');
const search = createSearch({
  config: { enabled: true, identity, concurrency: 1 },
  repository: {
    load: async () => ({ namespace: namespace(identity), items: sample.items, churches }),
  },
  provider: { identity, embed: async () => ({ identity, vectors: [sample.items[0].embedding] }) },
});
const post = (app, query) =>
  request(app)
    .post('/discovery-description')
    .set('Host', '127.0.0.1:4601')
    .set('Origin', 'http://127.0.0.1:4601')
    .send({ query });
test('frase original a tarjeta pública sin esperar explicación', async () => {
  const app = createApp({
    search,
    rag: { explain: () => assert.fail('La recuperación no llama RAG') },
  });
  const r = await post(app, 'Busco iglesia en Ñuñoa; me interesa ayuda social').expect(200);
  assert.equal(r.body.status, 'results');
  assert.equal(r.body.data.length, 1);
  const row = r.body.data[0];
  assert.equal(row.churchId, churches[0]._id);
  assert.equal(row.church.identification.name, churches[0].identification.name);
  assert.equal(r.body.diagnostic.evidence[0].topics[0].supported, true);
  assert.ok(!('topicEvidence' in row));
  const none = await post(app, 'Busco iglesia en Ñuñoa; me interesa reparar bicicletas').expect(
    200,
  );
  assert.equal(none.body.status, 'empty');
  assert.deepEqual(none.body.data, []);
  assert.ok(none.body.diagnostic.exploratory);
});
test('incertidumbre bloquea consulta, backend caído no relaja criterios', async () => {
  const r = await post(
    createApp({ search: () => assert.fail() }),
    'Necesito iglesia con piscina climatizada',
  ).expect(200);
  assert.equal(r.body.status, 'reformulate');
  const down = await post(
    createApp({ search: async () => ({ status: 'unavailable', code: 'TIMEOUT' }) }),
    'Busco iglesia en Macul',
  ).expect(503);
  assert.equal(down.body.status, 'unavailable');
});
test('cambio de visibilidad posterior al corpus excluye tarjeta', async () => {
  const local = createSearch({
    config: { enabled: true, identity },
    repository: {
      load: async () => ({
        namespace: namespace(identity),
        items: sample.items,
        churches: churches.map((c) => ({ ...c, active: false })),
      }),
    },
    provider: { identity, embed: () => assert.fail() },
  });
  assert.equal((await discover('Me interesa ayuda social', local)).status, 'empty');
});
test('respuesta tardía con transporte que ignora abort no reemplaza la consulta siguiente', async () => {
  const { createDescriptionClient } = await import('../../Frontend/src/localDescriptionClient.js');
  let release;
  const late = new Promise((resolve) => {
    release = resolve;
  });
  const client = createDescriptionClient(async (_url, options) => ({
    ok: true,
    json: async () =>
      JSON.parse(options.body).query === 'A' ? late : { status: 'empty', data: [] },
  }));
  const first = client.search('A');
  const second = await client.search('B');
  release({ status: 'results', data: [{ churchId: 'old' }] });
  assert.equal(second.status, 'empty');
  assert.equal((await first).status, 'superseded');
});
