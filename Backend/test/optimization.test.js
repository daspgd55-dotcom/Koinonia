const { test, before, after } = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  request = require('supertest'),
  jwt = require('jsonwebtoken'),
  mongoose = require('mongoose'),
  { randomUUID } = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server'),
  { connectDB, disconnectDB } = require('../src/config/db'),
  { createApp } = require('../src/app'),
  User = require('../src/models/user.model'),
  Church = require('../src/models/church.model'),
  Friend = require('../src/models/friendship.model'),
  Message = require('../src/models/message.model'),
  Interaction = require('../src/models/interaction.model');
const secret = 'optimization-isolated-secret-longer-than-32',
  app = createApp({ requireVerifiedEmail: false, jwtSecret: secret, corsOrigins: [] });
let mongo, user, church, friend;
const auth = () => ({
  Authorization:
    'Bearer ' +
    jwt.sign({ sv: 0 }, secret, {
      subject: user.id,
      issuer: 'koinonia',
      audience: 'koinonia-api',
      expiresIn: '1h',
    }),
});
before(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: '8.0.12', downloadDir: path.resolve(__dirname, '../.cache/mongodb') },
  });
  await connectDB(mongo.getUri('optimization_isolated'));
  user = await User.create({ email: 'optimization@example.test', password: 'test-unused' });
  church = await Church.create({
    identification: {
      name: 'Comunidad de prueba',
      description: 'Descripción extensa. '.repeat(200),
    },
    location: {
      commune: 'Santiago',
      address: 'Dirección pública',
      coordinates: { type: 'Point', coordinates: [-70, -33] },
    },
    contact: { email: 'hidden@example.test' },
    privateFields: { email: true },
    metadata: { dataStatus: 'published' },
    createdBy: user.id,
  });
  const peers = await User.insertMany(
    Array.from({ length: 30 }, (_, i) => ({
      name: 'Amigo ' + i,
      email: `peer${i}@example.test`,
      password: 'test-unused',
    })),
  );
  const friends = await Friend.insertMany(
    peers.map((p) => {
      const [a, b] = [user.id, p.id].sort();
      return { a, b, status: 'accepted', requestedBy: user.id };
    }),
  );
  friend = friends[0];
  await Message.insertMany(
    Array.from({ length: 65 }, (_, i) => ({
      friendship: friend.id,
      sender: user.id,
      recipient: peers[0].id,
      sequence: i + 1,
      clientId: randomUUID(),
      text: 'Mensaje ' + i,
      ...(i === 0 ? { resource: { type: 'church', id: church.id } } : {}),
    })),
  );
  await Friend.updateOne({ _id: friend.id }, { $set: { sequence: 65 } });
});
after(async () => {
  mongoose.set('debug', false);
  await disconnectDB();
  await mongo?.stop();
});
test('Lista de 30 amigos: cuatro consultas de datos en lugar de 62', async () => {
  const queries = [];
  mongoose.set('debug', (collection, method) => queries.push({ collection, method }));
  try {
    const r = await request(app).get('/api/friends').set(auth()).expect(200);
    assert.equal(r.body.data.length, 30);
    const dataQueries = queries.filter(
      (q) =>
        ['friendships', 'messages'].includes(q.collection) ||
        (q.collection === 'users' && q.method === 'find'),
    );
    assert.equal(dataQueries.length, 4);
    console.log(
      'PERF friends: 30 filas, ' + dataQueries.length + ' consultas de datos (antes: 62)',
    );
  } finally {
    mongoose.set('debug', false);
  }
});
test('Incremental no omite páginas, rechaza cursores contradictorios y refresca privacidad', async () => {
  const url = '/api/friends/' + friend.id + '/messages';
  const first = (
    await request(app)
      .get(url + '?after=0')
      .set(auth())
      .expect(200)
  ).body;
  assert.equal(first.data.length, 50);
  assert.equal(first.data[0].sequence, 1);
  assert.equal(first.data.at(-1).sequence, 50);
  const next = (
    await request(app)
      .get(url + '?after=50')
      .set(auth())
      .expect(200)
  ).body;
  assert.equal(next.data.length, 15);
  assert.equal(next.data[0].sequence, 51);
  assert.equal(
    (
      await request(app)
        .get(url + '?after=65')
        .set(auth())
        .expect(200)
    ).body.data.length,
    0,
  );
  await request(app)
    .get(url + '?after=1&before=2')
    .set(auth())
    .expect(400);
  await Church.updateOne({ _id: church.id }, { $set: { 'metadata.dataStatus': 'draft' } });
  const hidden = (
    await request(app)
      .get(url + '?after=65')
      .set(auth())
      .expect(200)
  ).body;
  assert.equal(hidden.resourceUpdates[0].resource, null);
  assert.equal(hidden.resourceUpdates[0].resourceUnavailable, true);
  await Church.updateOne({ _id: church.id }, { $set: { 'metadata.dataStatus': 'published' } });
});
test('Tarjeta compacta conserva mapa y privacidad; recomendación incluye guardado del usuario', async () => {
  const full = (await request(app).get('/api/churches/search').expect(200)).body,
    card = (await request(app).get('/api/churches/search?view=card').expect(200)).body;
  assert.equal(card.data[0]._id, church.id);
  assert.deepEqual(card.pagination, full.pagination);
  assert.ok(card.data[0].location.coordinates);
  assert.equal(card.data[0].contact, undefined);
  assert.equal(card.data[0].identification.description, undefined);
  assert.ok(!JSON.stringify(card).includes('hidden@example.test'));
  assert.ok(JSON.stringify(card).length < JSON.stringify(full).length / 2);
  console.log(
    'PERF search fixture bytes: full=' +
      Buffer.byteLength(JSON.stringify(full)) +
      ' card=' +
      Buffer.byteLength(JSON.stringify(card)),
  );
  await Interaction.create({ user: user.id, church: church.id, type: 'saved' });
  const r = (
    await request(app)
      .post('/api/recommendations')
      .set(auth())
      .send({ mode: 'traditional', limit: 20 })
      .expect(200)
  ).body;
  assert.equal(r.data.find((c) => c.churchId === church.id).saved, true);
});
