const { test, before, after } = require('node:test'),
  assert = require('node:assert/strict'),
  request = require('supertest'),
  jwt = require('jsonwebtoken'),
  path = require('node:path');
const { MongoMemoryReplSet } = require('mongodb-memory-server'),
  { connectDB, disconnectDB } = require('../src/config/db'),
  { createApp } = require('../src/app'),
  User = require('../src/models/user.model'),
  Church = require('../src/models/church.model');
const secret = 'isolated-subroles-test-long-secret-12345',
  app = createApp({
    jwtSecret: secret,
    requireVerifiedEmail: false,
    corsOrigins: [],
    enableTestUi: false,
  });
let mongo, c, other;
const users = {},
  tokens = {};
const auth = (k) => ({ Authorization: 'Bearer ' + tokens[k] });
before(async () => {
  mongo = await MongoMemoryReplSet.create({
    binary: { version: '8.0.12', downloadDir: path.resolve(__dirname, '../.cache/mongodb') },
  });
  await connectDB(mongo.getUri('subroles_isolated'));
  for (const [name, role] of [
    ['admin', 'admin'],
    ['owner', 'representative'],
    ['mod', 'representative'],
    ['editor', 'representative'],
    ['welcome', 'representative'],
    ['normal', 'user'],
    ['outsider', 'representative'],
  ]) {
    users[name] = await User.create({
      name,
      email: name + '@subroles.test',
      password: 'test-only',
      role,
    });
    tokens[name] = jwt.sign({ sv: 0 }, secret, {
      subject: users[name].id,
      issuer: 'koinonia',
      audience: 'koinonia-api',
      expiresIn: '1h',
    });
  }
  const seed = (name, reps, roles = []) =>
    Church.create({
      identification: { name },
      location: {
        commune: 'Santiago',
        coordinates: { type: 'Point', coordinates: [-70.6, -33.4] },
      },
      representatives: reps.map((k) => users[k]._id),
      representativeRoles: roles.map(([k, subrole]) => ({ user: users[k]._id, subrole })),
      visitSettings: { emailRecipients: ['private@example.test'] },
      createdBy: users.admin._id,
    });
  c = await seed(
    'Equipo',
    ['owner', 'mod', 'editor', 'welcome'],
    [
      ['owner', 'administrator'],
      ['mod', 'moderator'],
      ['editor', 'editor'],
      ['welcome', 'welcome'],
    ],
  );
  other = await seed('Otra', ['editor']);
});
after(async () => {
  await disconnectDB();
  await mongo?.stop();
});
test('Permisos por iglesia: contexto mínimo, edición, equipo y aislamiento', async () => {
  for (const k of ['mod', 'editor', 'welcome']) {
    const r = await request(app)
      .get('/api/churches/manage/' + c.id)
      .set(auth(k))
      .expect(200);
    assert.equal(r.body.data.visitSettings, undefined);
    assert.equal(r.body.data.representativeRoles, undefined);
    await request(app)
      .put('/api/churches/' + c.id)
      .set(auth(k))
      .send({})
      .expect(403);
    await request(app)
      .get('/api/churches/' + c.id + '/team')
      .set(auth(k))
      .expect(403);
  }
  await request(app)
    .get('/api/churches/' + c.id + '/team')
    .set(auth('outsider'))
    .expect(403);
  await request(app)
    .get('/api/churches/' + c.id + '/team')
    .set(auth('normal'))
    .expect(403);
  const rows = await request(app).get('/api/churches/manage').set(auth('editor'));
  assert.equal(rows.status, 200);
  assert.ok(rows.body.data.filter((x) => x._id === c.id).every((x) => !x.visitSettings));
  assert.ok(
    (
      await request(app)
        .get('/api/churches/manage/' + other.id)
        .set(auth('editor'))
        .expect(200)
    ).body.data.permissions.includes('church'),
  );
});
test('Editor gestiona contenido, moderador/bienvenida no; visitas limitadas', async () => {
  const body = { churchId: c.id, name: 'Grupo', type: 'youth' };
  await request(app).post('/api/communities').set(auth('editor')).send(body).expect(201);
  for (const k of ['mod', 'welcome']) {
    await request(app).post('/api/communities').set(auth(k)).send(body).expect(403);
    await request(app)
      .get('/api/events/manage?churchId=' + c.id)
      .set(auth(k))
      .expect(403);
  }
  for (const k of ['owner', 'mod', 'welcome'])
    assert.ok(
      (await request(app).get('/api/visits/churches').set(auth(k)).expect(200)).body.data.some(
        (x) => x._id === c.id,
      ),
    );
  assert.ok(
    !(
      await request(app).get('/api/visits/churches').set(auth('editor')).expect(200)
    ).body.data.some((x) => x._id === c.id),
  );
  const Experience = require('../src/models/experience.model'),
    e = await Experience.create({
      church: c._id,
      author: users.normal._id,
      displayName: 'Persona',
      category: 'new_member',
      title: 'Experiencia de prueba',
      body: 'Una experiencia de prueba suficientemente larga para validar.',
    });
  await request(app)
    .patch('/api/experiences/' + e.id + '/moderation')
    .set(auth('editor'))
    .send({ status: 'approved', version: 0 })
    .expect(403);
  await request(app)
    .patch('/api/experiences/' + e.id + '/moderation')
    .set(auth('mod'))
    .send({ status: 'approved', version: 0 })
    .expect(200);
});
test('Asignar usuario existente, impedir elevación, concurrencia y revocación inmediata', async () => {
  const endpoint = '/api/churches/' + c.id + '/team',
    ver = async () => (await Church.findById(c.id)).metadata.version,
    put = (who, id, subrole, version) =>
      request(app)
        .put(endpoint)
        .set(auth(who))
        .set('If-Match', '"' + version + '"')
        .send({ userId: id, subrole });
  await put('owner', users.normal.id, 'administrator', await ver()).expect(403);
  await put('owner', users.owner.id, 'editor', await ver()).expect(403);
  await put('owner', users.normal.id, 'editor', await ver()).expect(200);
  assert.equal((await User.findById(users.normal.id)).role, 'representative');
  assert.equal((await User.findById(users.normal.id).select('+sessionVersion')).sessionVersion, 1);
  const version = await ver(),
    results = await Promise.all(
      ['moderator', 'welcome'].map((r) => put('owner', users.normal.id, r, version)),
    );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  await put('owner', users.editor.id, 'remove', await ver()).expect(200);
  await request(app)
    .get('/api/communities/manage?churchId=' + c.id)
    .set(auth('editor'))
    .expect(403);
  await request(app)
    .get('/api/churches/manage/' + other.id)
    .set(auth('editor'))
    .expect(200);
  await put('admin', users.owner.id, 'moderator', await ver()).expect(409);
  assert.ok((await Church.findById(c.id)).teamAudit.length >= 3);
});

test('Cambios de rol, desactivación y reactivación revocan JWT anteriores', async () => {
  const account = users.normal,
    mint = (version) => jwt.sign({ sv: version }, secret, { subject: account.id, issuer: 'koinonia', audience: 'koinonia-api', expiresIn: '1h' });
  await request(app).patch('/api/users/' + account.id + '/role').set(auth('admin')).send({ role: 'representative' }).expect(200);
  let current = await User.findById(account.id).select('+sessionVersion');
  assert.equal(current.sessionVersion, 1, 'ascenso incrementa la versión');
  await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + tokens.normal).expect(401);
  let currentToken = mint(1);
  await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + currentToken).expect(200);
  const setActivity = (active) => request(app).patch('/api/users/manage/' + account.id).set(auth('admin')).send({
    name: current.name, position: current.position || '', role: current.role, active, expectedUpdatedAt: current.updatedAt.toISOString(),
  });
  await setActivity(false).expect(200);
  current = await User.findById(account.id).select('+sessionVersion');
  assert.equal(current.sessionVersion, 2, 'baja de actividad incrementa la versión');
  await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + currentToken).expect(401);
  await setActivity(true).expect(200);
  current = await User.findById(account.id).select('+sessionVersion');
  assert.equal(current.sessionVersion, 3, 'reactivación no revive tokens anteriores');
  await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + currentToken).expect(401);
  await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + mint(3)).expect(200);
  await request(app).patch('/api/users/' + account.id + '/role').set(auth('admin')).send({ role: 'user' }).expect(200);
  current = await User.findById(account.id).select('+sessionVersion');
  assert.equal(current.sessionVersion, 4, 'baja de rol incrementa la versión');
});

test('Eventos, avisos y metadatos públicos respetan el subrol vigente', async () => {
  const e = (
    await request(app)
      .post('/api/events')
      .set(auth('owner'))
      .send({
        churchId: c.id,
        title: 'Evento de permisos',
        description: 'Prueba aislada',
        startsAt: '2099-10-15T19:00',
        location: { address: 'Plaza de prueba', commune: 'Santiago' },
      })
      .expect(201)
  ).body.data;
  for (const who of ['mod', 'welcome', 'outsider']) {
    await request(app)
      .get('/api/events/manage/' + e._id)
      .set(auth(who))
      .expect(403);
    await request(app)
      .get('/api/events/' + e._id + '/participation-counts')
      .set(auth(who))
      .expect(403);
    await request(app)
      .patch('/api/events/' + e._id)
      .set(auth(who))
      .set('If-Match', '"1"')
      .send({ title: 'Intento no autorizado' })
      .expect(403);
  }
  const Visit = require('../src/models/visit.model'),
    visit = await Visit.create({
      church: c.id,
      visitor: users.outsider.id,
      churchName: 'Equipo',
      visitorName: 'Visitante',
      optionKey: 'test',
      meeting: 'Culto',
      startsAt: new Date('2099-01-01'),
      endsAt: new Date('2099-01-02'),
      events: [{ audience: 'staff', kind: 'new', text: 'Aviso privado' }],
    });
  for (const who of ['mod', 'welcome'])
    assert.ok(
      (await request(app).get('/api/notifications').set(auth(who)).expect(200)).body.data.some(
        (n) => n.visitId === visit.id,
      ),
    );
  assert.ok(
    !(await request(app).get('/api/notifications').set(auth('editor')).expect(200)).body.data.some(
      (n) => n.visitId === visit.id,
    ),
  );
  await request(app)
    .patch('/api/notifications/' + visit.events[0].id + '/read')
    .set(auth('editor'))
    .expect(404);
  assert.deepEqual(
    (
      await request(app)
        .get('/api/churches/management-permissions')
        .set(auth('welcome'))
        .expect(200)
    ).body.permissions,
    ['visits'],
  );
  await Church.updateOne({ _id: c.id }, { $set: { 'metadata.dataStatus': 'published' } });
  const data = (
    await request(app)
      .get('/api/churches/' + c.id)
      .expect(200)
  ).body.data;
  for (const key of ['teamAudit', 'representativeRoles', 'representatives', 'visitSettings'])
    assert.equal(data[key], undefined);
});
