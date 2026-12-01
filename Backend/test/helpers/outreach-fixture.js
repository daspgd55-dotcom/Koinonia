const path = require('node:path'),
  { randomUUID } = require('node:crypto'),
  assert = require('node:assert/strict'),
  jwt = require('jsonwebtoken'),
  bcrypt = require('bcryptjs'),
  request = require('supertest'),
  { MongoMemoryReplSet } = require('mongodb-memory-server'),
  mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../../src/config/db'),
  { createApp } = require('../../src/app'),
  User = require('../../src/models/user.model'),
  Church = require('../../src/models/church.model'),
  Invitation = require('../../src/models/church-outreach-invitation.model'),
  base = require('../../src/services/church-outreach.service'),
  legal = require('../../src/config/church-outreach-legal');
const password = 'Isolated-password-123',
  originalLegal = legal.current,
  originalFetch = global.fetch;
const legalFixture = {
  enabled: true,
  terms: {
    version: 'ISOLATED-TEST-ONLY',
    text: 'Documento sintético de prueba. No apto para un piloto real.',
  },
  privacy: {
    version: 'ISOLATED-TEST-ONLY',
    text: 'Política ficticia usada exclusivamente en la base efímera.',
  },
  revision: 'a'.repeat(64),
};
const cfg = {
  jwtSecret: 'outreach-isolated-test-secret-never-use-in-production',
  requireVerifiedEmail: true,
  verificationPaused: true,
  corsOrigins: [],
  enableTestUi: false,
  securityPolicy: { mailQueueEnabled: true },
  mail: {
    key: 'simulated-never-real',
    from: 'Koinonia QA <qa@example.test>',
    appUrl: 'https://example.test',
  },
  mailQueue: { activeKeyId: 'test', keys: { test: Buffer.alloc(32, 4).toString('base64') } },
  mfa: { activeKeyId: 'test', keys: { test: Buffer.alloc(32, 8).toString('base64') } },
  mailWebhookSecret: 'whsec_' + Buffer.alloc(32, 9).toString('base64'),
  outreachMail: { enabled: true, manualUrl: null },
};
async function start() {
  global.fetch = async () => {
    throw Error('External fetch forbidden in isolated outreach verification');
  };
  const mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1 },
      binary: { version: '8.0.12', downloadDir: path.resolve(__dirname, '../../.cache/mongodb') },
    }),
    name = 'outreach_isolated_' + randomUUID().replaceAll('-', ''),
    uri = mongo.getUri(name);
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:/);
  await connectDB(uri);
  assert.equal(mongoose.connection.name, name);
  await Promise.all([
    require('../../src/models/mfa.model').init(),
    require('../../src/models/mail-event.model').init(),
  ]);
  const app = createApp(cfg);
  app.locals.mailFetch = async () => {
    throw Error('Direct email forbidden');
  };
  return {
    app,
    mongo,
    name,
    async stop() {
      legal.current = originalLegal;
      global.fetch = originalFetch;
      await disconnectDB();
      await mongo.stop();
    },
  };
}
async function reset() {
  assert.match(mongoose.connection.name, /^outreach_isolated_/);
  for (const c of Object.values(mongoose.connection.collections)) await c.deleteMany({});
  legal.current = () => structuredClone(legalFixture);
}
async function account(email = 'admin@example.test', role = 'admin') {
  return User.create({
    email,
    name: email.split('@')[0],
    password: await bcrypt.hash(password, 4),
    role,
    emailVerifiedAt: new Date(),
  });
}
function token(user, mfa = false) {
  return jwt.sign({ sv: user.sessionVersion || 0, mfa }, cfg.jwtSecret, {
    subject: String(user._id),
    issuer: 'koinonia',
    audience: 'koinonia-api',
    expiresIn: '1h',
  });
}
function api(app, method, url, body, user, headers = {}) {
  let r = request(app)[method]('/api' + url);
  if (user) r = r.set('Authorization', 'Bearer ' + token(user));
  for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
  return body === undefined ? r : r.send(body);
}
async function seed(
  admin,
  {
    email = 'contact@example.test',
    name = 'Iglesia Sintética QA',
    representatives = [],
    representativeRoles = [],
    active = true,
  } = {},
) {
  const church = await Church.create({
    identification: { name },
    location: {
      address: 'Dirección ficticia 123',
      commune: 'Santiago',
      city: 'Santiago',
      coordinates: { type: 'Point', coordinates: [-70.6, -33.4] },
    },
    contact: { email: 'published@example.test' },
    metadata: { dataStatus: 'draft' },
    active,
    representatives,
    representativeRoles,
    visitSettings: { accessMode: 'selected', representativeIds: representatives },
    createdBy: admin._id,
  });
  let row = await base.create(
    {
      churchId: church.id,
      recipient: { email },
      contactSource: {
        kind: 'direct_contact',
        collectedAt: new Date(Date.now() - 10000).toISOString(),
        evidence: 'Synthetic isolated fixture; never contact real churches',
      },
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    },
    admin,
  );
  row = await base.act(
    row.id,
    row.version,
    {
      action: 'review_target',
      reason: 'Revisión sintética aislada',
      acknowledgeExistingTeam: true,
      acknowledgeInactive: true,
    },
    admin,
  );
  return { row, church };
}
async function link(app, row, admin) {
  const r = await api(app, 'post', '/church-outreach-invitations/' + row.id + '/link', {}, admin, {
    'If-Match': '"' + row.version + '"',
  }).expect(200);
  return r.body.path.match(/token=([a-f0-9]{64})/)[1];
}
async function submit(app, row, admin, reps, { participates = false, respondentEmail } = {}) {
  const raw = await link(app, row, admin),
    begun = await api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200),
    respondent = {
      name: 'Coordinación QA',
      relationship: 'Contacto que solo coordina',
      ...(respondentEmail ? { email: respondentEmail } : {}),
    };
  await api(
    app,
    'post',
    '/church-outreach-access/response',
    {
      answer: 'received',
      submission: {
        respondent,
        participates,
        representatives: reps,
        consent: {
          revision: legalFixture.revision,
          terms: true,
          privacy: true,
          authorized: true,
          communications: true,
        },
      },
    },
    null,
    { 'X-Outreach-Session': begun.body.sessionToken },
  ).expect(200);
  return Invitation.findById(row.id);
}
async function review(app, row, admin, people, key = randomUUID()) {
  const detail = await base.detail(row.id),
    body = {
      action: 'people',
      reason: 'Revisión y aprobación sintética',
      targetFingerprint: detail.target.fingerprint,
      people,
    };
  return api(app, 'post', '/church-outreach-invitations/' + row.id + '/review', body, admin, {
    'If-Match': '"' + row.version + '"',
    'Idempotency-Key': key,
  });
}
module.exports = {
  start,
  reset,
  account,
  token,
  api,
  seed,
  link,
  submit,
  review,
  cfg,
  password,
  legal,
  originalLegal,
  legalFixture,
  User,
  Church,
  Invitation,
  base,
};
