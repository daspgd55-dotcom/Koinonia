const test = require('node:test'),
  assert = require('node:assert/strict');
const Church = require('../src/models/church.model'),
  { Types } = require('mongoose');
const controller = require('../src/controllers/church.controller');
const { prepareChurch, planSync } = require('../src/services/church-embedding-document.lab');
const { localRepository } = require('../src/services/semantic/local-repository');
const { createSearch } = require('../src/services/semantic/search');
const { hash } = require('../src/services/semantic/contracts');
const { inputText } = require('../src/services/local-embeddings.lab');
const fixture = require('./semantic-v2-fixture.cjs');

test('edición autorizada y recuperación v2 con corpus atrasado y renovación incremental', async (t) => {
  const admin = new Types.ObjectId(),
    editor = new Types.ObjectId();
  const church = (name, commune) =>
    new Church({
      active: true,
      metadata: { version: 1, testData: true, dataStatus: 'published' },
      identification: { name, description: 'Descripción inicial' },
      location: { commune, coordinates: { type: 'Point', coordinates: [-70, -33] } },
      representatives: [admin, editor],
      representativeRoles: [
        { user: admin, subrole: 'administrator' },
        { user: editor, subrole: 'editor' },
      ],
    });
  const a = church('Ficha Alfa', 'Macul'),
    b = church('Ficha Beta', 'Maipú'),
    docs = [a, b];
  for (const doc of docs) t.mock.method(doc, 'save', async () => doc);
  t.mock.method(Church, 'findOne', (filter) => ({
    session: async () =>
      docs.find((c) => String(c._id) === String(filter._id) && c.active === filter.active),
  }));
  const payload = (c) => ({
    identification: { name: c.identification.name, description: c.identification.description },
    location: {
      commune: c.location.commune,
      coordinates: { type: 'Point', coordinates: [-70, -33] },
      accessibilityDetails: { elevator: c.location.accessibilityDetails?.elevator || 'unknown' },
    },
    doctrine: { characteristics: [...(c.doctrine?.characteristics || [])] },
    verification: { authorized: true },
  });
  async function edit(c, patch, user = admin, version = c.metadata.version) {
    const body = payload(c);
    patch(body);
    await controller.update(
      {
        body,
        params: { id: String(c._id) },
        user: { _id: user, role: 'representative' },
        get: () => JSON.stringify(String(version)),
      },
      { json: () => {} },
    );
  }
  const vector = Array.from({ length: 768 }, (_, i) => Number(i === 0));
  let items = [];
  function refresh() {
    const fresh = docs.flatMap((d) =>
      prepareChurch(d).filter((f) => !f.source.field.startsWith('location.')),
    );
    const delta = planSync(fresh, items),
      old = new Map(items.map((d) => [d._id, d]));
    const changed = new Set(delta.upsert.map((d) => d._id));
    items = fresh.map((d) =>
      changed.has(d._id)
        ? { ...d, inputHash: hash(inputText(d, 'document')), embedding: vector }
        : old.get(d._id),
    );
    return delta;
  }
  const repo = localRepository({
    identity: fixture.identity,
    readFile: async () => JSON.stringify({ ...fixture.sample, items }),
    codeVersions: async () => fixture.code,
    readChurches: async (ids) =>
      docs.filter((d) => ids.includes(String(d._id))).map((d) => d.toObject()),
  });
  const search = createSearch({
    config: { enabled: true, identity: fixture.identity, timeoutMs: 10000, concurrency: 1 },
    repository: repo,
    provider: {
      identity: fixture.identity,
      embed: async () => ({ identity: fixture.identity, vectors: [vector] }),
    },
  });
  const ask = async (q) => {
    const r = await search({ requirementsText: q, interestText: '' });
    assert.equal(r.status, 'available', r.code);
    return r;
  };
  const accepted = (r, c) => r.accepted.some((x) => x.churchId === String(c._id));
  const fact = (r, c) =>
    r.held.find((x) => x.churchId === String(c._id)).validation.requirements.at(-1);
  refresh();
  const macul = 'Busco iglesia en Macul con Santa Trinidad',
    nunoa = 'Busco iglesia en Ñuñoa con Santa Trinidad',
    lift = 'Busco iglesia en Maipú con ascensor';
  assert.equal(fact(await ask(macul), a).status, 'unknown');
  const trinity = (x) => {
    x.doctrine.characteristics = ['Santa Trinidad'];
  };
  await assert.rejects(edit(a, trinity, editor), (e) => e.status === 403 || e.code === 'FORBIDDEN');
  await assert.rejects(edit(a, trinity, admin, 0), (e) => e.code === 'STALE_VERSION');
  await edit(a, trinity);
  assert.ok(accepted(await ask(macul), a));
  assert.equal(refresh().upsert.length, 1);
  assert.ok(accepted(await ask(macul), a));
  assert.ok(items.some((d) => d.source.field === 'doctrine.characteristics'));
  await edit(a, (x) => {
    x.location.commune = 'Ñuñoa';
  });
  assert.ok(!accepted(await ask(macul), a));
  const waiting = await ask(nunoa);
  assert.ok(!accepted(waiting, a));
  assert.equal(waiting.sampleDiagnostic?.code, 'refresh_pending');
  assert.ok(refresh().upsert.length >= 2);
  assert.ok(accepted(await ask(nunoa), a));
  const savedTag = items.find((d) => d.source.field === 'doctrine.characteristics');
  await edit(a, (x) => {
    x.doctrine.characteristics = [];
  });
  const removed = await ask(nunoa);
  assert.ok(!accepted(removed, a));
  assert.ok(removed.excludedDocuments > 0);
  assert.equal(refresh().remove.length, 1);
  items.push(savedTag);
  assert.equal(fact(await ask(nunoa), a).status, 'unknown');
  const thematic = await search({
    requirementsText: 'Busco iglesia en Ñuñoa',
    interestText: 'Santa Trinidad',
  });
  assert.equal(thematic.status, 'available');
  assert.equal(thematic.excludedDocuments, 1);
  assert.ok(!accepted(thematic, a));
  assert.ok(thematic.exploratory.some((row) => row.churchId === String(a._id)));
  assert.ok(!thematic.exploratory.some((row) => row.fragment?.includes('Santa Trinidad')));
  assert.equal(refresh().remove.length, 1);
  assert.ok(!accepted(await ask(nunoa), a));
  assert.equal(fact(await ask(lift), b).status, 'unknown');
  for (const state of ['yes', 'no']) {
    await edit(b, (x) => {
      x.location.accessibilityDetails.elevator = state;
    });
    const r = await ask(lift);
    if (state === 'yes') assert.ok(accepted(r, b));
    else assert.equal(fact(r, b).reason, 'explicit_no');
    assert.equal(refresh().upsert.length, 0);
    assert.equal(accepted(await ask(lift), b), state === 'yes');
  }
});
