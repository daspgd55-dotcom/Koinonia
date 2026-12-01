const { test, before, after, beforeEach } = require('node:test'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto'),
  mongoose = require('mongoose'),
  { Webhook } = require('svix'),
  f = require('./helpers/outreach-fixture');
const Access = require('../src/models/church-outreach-access.model'),
  Member = require('../src/models/church-outreach-member.model'),
  Event = require('../src/models/church-outreach-event.model'),
  Contact = require('../src/models/church-outreach-contact.model'),
  Mail = require('../src/models/church-outreach-mail.model'),
  Batch = require('../src/models/church-outreach-mail-batch.model'),
  Job = require('../src/models/mail-job.model'),
  queue = require('../src/services/mail-queue.service'),
  mail = require('../src/services/church-outreach-mail.service');
let env, app, admin;
before(async () => {
  env = await f.start();
  app = env.app;
});
after(async () => env?.stop());
beforeEach(async () => {
  await f.reset();
  admin = await f.account();
});
const rep = (email, role = 'administrator', name = 'Persona QA') => ({
    email,
    name,
    proposedSubrole: role,
  }),
  dec = (email, subrole = 'administrator', extra = {}) => ({
    email,
    state: 'approved',
    subrole,
    ...extra,
  }),
  ok = (r) => assert.equal(r.status, 200, JSON.stringify(r.body));
test('No contacto posterior al encolado impide llamar al transporte', async () => {
  const { row } = await f.seed(admin),
    b = await batch(row);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  await queue.reconcile();
  await Contact.updateOne({ _id: row.contactKey }, { $set: { noContact: true } });
  let calls = 0;
  await queue.runOne(f.cfg, {
    send: async () => {
      calls++;
      return { ok: true };
    },
  });
  assert.equal(calls, 0);
  assert.equal((await Job.findOne()).state, 'obsolete');
});
async function approved(reps = [rep('owner@example.test')], options = {}) {
  const seeded = await f.seed(admin, options);
  seeded.row = await f.submit(app, seeded.row, admin, reps);
  const r = await f.review(
    app,
    seeded.row,
    admin,
    reps.map((p) => dec(p.email, p.proposedSubrole)),
  );
  ok(r);
  seeded.row = await f.Invitation.findById(seeded.row.id);
  return seeded;
}
async function memberLink(row, email) {
  row = await f.Invitation.findById(row.id);
  const r = await f
    .api(app, 'post', '/church-outreach-invitations/' + row.id + '/member-link', { email }, admin, {
      'If-Match': '"' + row.version + '"',
    })
    .expect(200);
  return r.body.path.match(/token=([a-f0-9]{64})/)[1];
}
async function batch(row, kind = 'institutional', email, reminder = false) {
  return mail.prepare(
    [{ invitation: row.id, kind, ...(email ? { email } : {}), reminder }],
    randomUUID(),
    admin,
    f.cfg,
  );
}
function webhook(type, job, id = randomUUID()) {
  const timestamp = new Date(),
    body = JSON.stringify({
      type,
      created_at: timestamp.toISOString(),
      data: { email_id: job.providerId, tags: { koinonia_message: job.id } },
    });
  return require('supertest')(app)
    .post('/api/webhooks/resend')
    .set('Content-Type', 'application/json')
    .set('svix-id', id)
    .set('svix-timestamp', String(Math.floor(timestamp / 1000)))
    .set('svix-signature', new Webhook(f.cfg.mailWebhookSecret).sign(id, timestamp, body))
    .send(body);
}
test('GET/scanners no consumen; manipulación de token, propósito y destino se rechaza', async () => {
  const { row, church } = await f.seed(admin),
    raw = await f.link(app, row, admin),
    before = (await f.Invitation.findById(row.id)).version;
  await f.api(app, 'get', '/church-outreach-access/begin?token=' + raw).expect(404);
  assert.equal((await Access.findOne()).consumedAt, undefined);
  assert.equal((await f.Invitation.findById(row.id)).version, before);
  await f
    .api(app, 'post', '/church-outreach-access/begin', { token: raw, church: church.id })
    .expect(400);
  await f.api(app, 'post', '/church-outreach-access/begin', { token: 'f'.repeat(64) }).expect(400);
  const r = await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200);
  assert.equal(r.body.church.name, church.identification.name);
  assert.equal(r.body.recipient, undefined);
  assert.equal(r.body.church.contact, undefined);
  await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(400);
  await f
    .api(app, 'post', '/church-outreach-access/begin', { token: r.body.sessionToken })
    .expect(400);
  assert.equal((await f.Invitation.findById(row.id)).response.state, 'awaiting_response');
  assert.equal(await Event.countDocuments({ action: 'response_recorded' }), 0);
  assert.ok(!JSON.stringify(await Access.find().select('+tokenHash').lean()).includes(raw));
});
test('Renovación invalida enlace y sesión; caducidad y revocación son efectivas', async () => {
  let { row } = await f.seed(admin);
  const raw = await f.link(app, row, admin),
    r = await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200);
  await f.Invitation.updateOne({ _id: row.id }, { $set: { lastLinkIssuedAt: new Date(0) } });
  row = await f.Invitation.findById(row.id);
  const newRaw = await f.link(app, row, admin);
  await f
    .api(app, 'post', '/church-outreach-access/response', { answer: 'declined' }, null, {
      'X-Outreach-Session': r.body.sessionToken,
    })
    .expect(400);
  await Access.updateMany(
    { consumedAt: null, revokedAt: null },
    { $set: { expiresAt: new Date(0) } },
  );
  await f.api(app, 'post', '/church-outreach-access/begin', { token: newRaw }).expect(400);
  row = await f.Invitation.findById(row.id);
  await f.base.act(
    row.id,
    row.version,
    { action: 'revoke', reason: 'Revocación de prueba' },
    admin,
  );
  await f.api(app, 'post', '/church-outreach-access/begin', { token: newRaw }).expect(400);
});
test('Contacto equivocado y no contacto no cambian iglesia; la supresión sobrevive a otro ciclo', async () => {
  for (const answer of ['wrong_contact', 'wrong_church', 'no_contact']) {
    const { row, church } = await f.seed(admin, { email: answer + '@example.test' }),
      raw = await f.link(app, row, admin),
      r = await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200);
    await f
      .api(app, 'post', '/church-outreach-access/response', { answer }, null, {
        'X-Outreach-Session': r.body.sessionToken,
      })
      .expect(200);
    const stored = await f.Invitation.findById(row.id);
    assert.equal(String(stored.church), church.id);
    assert.equal((await f.Church.findById(church.id)).representatives.length, 0);
    if (answer === 'no_contact') {
      assert.equal((await Contact.findById(row.contactKey)).noContact, true);
      await assert.rejects(() =>
        f.base.create(
          {
            churchId: church.id,
            recipient: row.recipient,
            contactSource: {
              ...(row.contactSource.toObject?.() || row.contactSource),
              collectedAt: new Date(0).toISOString(),
            },
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            acknowledgeRelated: true,
          },
          admin,
        ),
      );
    }
  }
});
test('Inicio simultáneo genera una sola sesión; admin exclusivo y cuotas', async () => {
  const { row } = await f.seed(admin),
    raw = await f.link(app, row, admin),
    results = await Promise.all(
      [1, 2].map(() => f.api(app, 'post', '/church-outreach-access/begin', { token: raw })),
    );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
  assert.equal(await Access.countDocuments({ purpose: 'institutional_session' }), 1);
  const normal = await f.account('user@example.test', 'user');
  await f.api(app, 'get', '/church-outreach-invitations/inbox', undefined, normal).expect(403);
  for (let i = 0; i < 10; i++)
    await f
      .api(app, 'post', '/church-outreach-access/begin', { token: 'b'.repeat(64) })
      .expect(400);
  await f.api(app, 'post', '/church-outreach-access/begin', { token: 'b'.repeat(64) }).expect(429);
});
test('Coordinador no representante, correo inicial compartido y validación de duplicados/consentimiento', async () => {
  let { row } = await f.seed(admin);
  row = await f.submit(app, row, admin, [rep('contact@example.test')]);
  assert.equal(row.respondentParticipates, false);
  assert.equal(row.response.respondent.email, undefined);
  assert.equal(row.proposedRepresentatives[0].email, row.recipient.email);
  const schema = require('../src/validation/church-outreach-response');
  assert.equal(
    schema.safeParse({
      answer: 'received',
      submission: {
        respondent: { name: 'Contacto', relationship: 'Coordinador' },
        participates: false,
        representatives: [rep('duplicate@example.test'), rep(' DUPLICATE@example.test ')],
        consent: {
          revision: f.legalFixture.revision,
          terms: true,
          privacy: true,
          authorized: true,
          communications: true,
        },
      },
    }).success,
    false,
  );
  assert.equal(await f.User.countDocuments(), 1);
});
test('Textos pendientes bloquean propuesta pero no retirada', async () => {
  f.legal.current = () => ({ enabled: false });
  const { row } = await f.seed(admin),
    raw = await f.link(app, row, admin),
    r = await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200);
  assert.equal(r.body.legal.enabled, false);
  const body = {
    answer: 'received',
    submission: {
      respondent: { name: 'Contacto', relationship: 'Coordinación' },
      participates: false,
      representatives: [rep('legal@example.test')],
      consent: {
        revision: f.legalFixture.revision,
        terms: true,
        privacy: true,
        authorized: true,
        communications: true,
      },
    },
  };
  await f
    .api(app, 'post', '/church-outreach-access/response', body, null, {
      'X-Outreach-Session': r.body.sessionToken,
    })
    .expect(409);
  await f
    .api(app, 'post', '/church-outreach-access/response', { answer: 'declined' }, null, {
      'X-Outreach-Session': r.body.sessionToken,
    })
    .expect(200);
});
test('Doble aprobación idempotente prepara una invitación y no crea cuentas ni equipos', async () => {
  let { row, church } = await f.seed(admin);
  row = await f.submit(app, row, admin, [rep('owner@example.test')]);
  const key = randomUUID(),
    results = await Promise.all(
      [1, 2].map(() => f.review(app, row, admin, [dec('owner@example.test')], key)),
    );
  results.forEach(ok);
  assert.equal(await Member.countDocuments(), 1);
  assert.equal(await Event.countDocuments({ action: 'people_reviewed' }), 1);
  assert.equal(await f.User.countDocuments(), 1);
  assert.equal((await f.Church.findById(church.id)).representatives.length, 0);
  const altered = await f.review(app, row, admin, [dec('owner@example.test', 'editor')], key);
  assert.equal(altered.status, 409);
});
test('Sin administrador se rechaza aprobación; cambio concurrente obliga revisar y no concede nada', async () => {
  let { row, church } = await f.seed(admin);
  row = await f.submit(app, row, admin, [rep('editor@example.test', 'editor')]);
  assert.equal(
    (await f.review(app, row, admin, [dec('editor@example.test', 'editor')])).status,
    409,
  );
  assert.equal(await Member.countDocuments(), 0);
  church.identification.name = 'Ficha cambiada';
  await church.save();
  assert.equal((await f.review(app, row, admin, [dec('editor@example.test')])).status, 409);
});
test('Acepta primero administrador, luego nueva cuenta; idempotencia y Church conservan relaciones', async () => {
  const owner = await f.account('owner@example.test', 'user'),
    { row, church } = await approved([rep(owner.email), rep('new@example.test', 'editor')]);
  await mongoose.connection
    .collection('outreach_relation_sentinel')
    .insertOne({ church: church._id, value: 'preservar' });
  await mongoose.connection
    .collection('churchregistrationrequests')
    .insertOne({ reference: 'legacy-sentinel', value: 'preservar' });
  const before = await f.Church.findById(church.id).lean(),
    ownerLink = await memberLink(row, owner.email),
    newLink = await memberLink(row, 'new@example.test');
  await f
    .api(app, 'post', '/auth/register', {
      email: 'new@example.test',
      password: f.password,
      name: 'Cuenta nueva',
    })
    .expect(201);
  const fresh = await f.User.findOne({ email: 'new@example.test' });
  await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: newLink, answer: 'accept' },
      fresh,
    )
    .expect(409);
  await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: ownerLink, answer: 'accept' },
      fresh,
    )
    .expect(400);
  const r = await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: ownerLink, answer: 'accept' },
      owner,
    )
    .expect(200);
  assert.equal(r.body.reauthRequired, true);
  await f.api(app, 'get', '/users/me', undefined, owner).expect(401);
  await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: newLink, answer: 'accept' },
      fresh,
    )
    .expect(200);
  const currentOwner = await f.User.findById(owner.id).select('+sessionVersion');
  await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: ownerLink, answer: 'accept' },
      currentOwner,
    )
    .expect(200);
  const after = await f.Church.findById(church.id).lean();
  assert.equal(after.representatives.length, 2);
  assert.deepEqual(after.representativeRoles.map((p) => p.subrole).sort(), [
    'administrator',
    'editor',
  ]);
  for (const key of ['_id', 'active', 'contact', 'verification', 'visitSettings', 'location'])
    assert.deepEqual(after[key], before[key]);
  assert.equal(after.metadata.dataStatus, before.metadata.dataStatus);
  assert.equal(
    await mongoose.connection
      .collection('outreach_relation_sentinel')
      .countDocuments({ church: church._id }),
    1,
  );
  assert.equal(
    await mongoose.connection
      .collection('churchregistrationrequests')
      .countDocuments({ reference: 'legacy-sentinel' }),
    1,
  );
});
test('Equipo existente conserva función previa y no duplica relaciones', async () => {
  const owner = await f.account('owner@example.test', 'representative'),
    editor = await f.account('editor@example.test', 'representative');
  let { row, church } = await f.seed(admin, {
    representatives: [owner._id, editor._id],
    representativeRoles: [
      { user: owner._id, subrole: 'administrator' },
      { user: editor._id, subrole: 'editor' },
    ],
  });
  row = await f.submit(app, row, admin, [rep(editor.email, 'moderator')]);
  ok(await f.review(app, row, admin, [dec(editor.email, 'moderator')]));
  assert.equal((await Member.findOne()).subrole, 'editor');
  const raw = await memberLink(row, editor.email);
  await f
    .api(app, 'post', '/church-outreach-members/respond', { token: raw, answer: 'accept' }, editor)
    .expect(200);
  assert.equal(
    (await f.Church.findById(church.id)).representativeRoles.find(
      (r) => String(r.user) === editor.id,
    ).subrole,
    'editor',
  );
  const others = Array.from({ length: 18 }, () => new mongoose.Types.ObjectId());
  await f.Church.updateOne({ _id: church.id }, { $push: { representatives: { $each: others } } });
  assert.equal((await f.Church.findById(church.id)).representatives.length, 20);
});
test('Funciones individuales explícitas y cambio deliberado no degradan el último administrador', async () => {
  const owner = await f.account('owner@example.test', 'representative'),
    editor = await f.account('editor@example.test', 'representative');
  let { row, church } = await f.seed(admin, {
    representatives: [owner._id, editor._id],
    representativeRoles: [
      { user: owner._id, subrole: 'administrator' },
      { user: editor._id, subrole: 'editor' },
    ],
  });
  row = await f.submit(app, row, admin, [rep(editor.email, 'welcome'), rep(owner.email, 'editor')]);
  assert.equal(
    (await f.review(app, row, admin, [dec(owner.email, 'editor', { changeExistingRole: true })]))
      .status,
    409,
  );
  ok(await f.review(app, row, admin, [dec(editor.email, 'welcome', { changeExistingRole: true })]));
  await f
    .api(
      app,
      'post',
      '/church-outreach-members/respond',
      { token: await memberLink(row, editor.email), answer: 'accept' },
      editor,
    )
    .expect(200);
  assert.equal(
    (await f.Church.findById(church.id)).representativeRoles.find(
      (r) => String(r.user) === editor.id,
    ).subrole,
    'welcome',
  );
});
test('Verificación, MFA inscrito y exigencia MFA administrativa no se eluden', async () => {
  const owner = await f.account('owner@example.test', 'user'),
    { row } = await approved([rep(owner.email)]),
    raw = await memberLink(row, owner.email),
    Mfa = require('../src/models/mfa.model');
  await Mfa.create({ user: owner._id, active: true });
  await f.api(app, 'post', '/church-outreach-members/inspect', { token: raw }, owner).expect(401);
  await require('supertest')(app)
    .post('/api/church-outreach-members/inspect')
    .set('Authorization', 'Bearer ' + f.token(owner, true))
    .send({ token: raw })
    .expect(200);
  await Mfa.deleteMany({});
  await f.User.updateOne(
    { _id: owner.id },
    { $set: { emailVerifiedAt: null, emailVerificationRequired: true } },
  );
  const strict = require('../src/app').createApp({ ...f.cfg, verificationPaused: false });
  await f
    .api(strict, 'post', '/church-outreach-members/inspect', { token: raw }, owner)
    .expect(403);
  const strictMfa = require('../src/app').createApp({
    ...f.cfg,
    securityPolicy: { mailQueueEnabled: true, adminMfaRequired: true },
  });
  await f.api(strictMfa, 'get', '/church-outreach-invitations/inbox', undefined, admin).expect(403);
});
test('Aceptación individual concurrente asigna una sola vez', async () => {
  const owner = await f.account('owner@example.test', 'user'),
    { row } = await approved([rep(owner.email)]),
    raw = await memberLink(row, owner.email);
  const results = await Promise.all(
    [1, 2].map(() =>
      f.api(
        app,
        'post',
        '/church-outreach-members/respond',
        { token: raw, answer: 'accept' },
        owner,
      ),
    ),
  );
  results.forEach(ok);
  assert.equal(await Event.countDocuments({ action: 'member_accepted' }), 1);
  assert.equal((await f.Church.findById(row.church)).representatives.length, 1);
});
test('Lote preview/simulación sin tokens ni trabajos; huella estable tras persistencia e idempotencia de encolado', async () => {
  const { row } = await f.seed(admin),
    b = await batch(row);
  assert.equal(b.preview.items[0].eligible, true);
  assert.equal(await Access.countDocuments(), 0);
  const stored = await Batch.findById(b.id),
    current = await mail.plans(stored.selections, f.cfg);
  assert.equal(current.digest, b.digest);
  await f
    .api(app, 'post', '/church-outreach-mail-batches/' + b.id + '/simulate', {}, admin)
    .expect(200);
  assert.equal(await Job.countDocuments(), 0);
  assert.equal(await Access.countDocuments(), 0);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  assert.equal(await Mail.countDocuments(), 1);
  assert.equal(await Access.countDocuments(), 1);
  const normal = await Mail.findOne();
  assert.equal(normal.mailOutbox, undefined);
  await Promise.all([queue.reconcile(), queue.reconcile()]);
  assert.equal(await Job.countDocuments(), 1);
});
test('Cola reintenta con la misma clave, conserva hash, y distingue proveedor/entrega/apertura', async () => {
  const { row } = await f.seed(admin),
    b = await batch(row);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  await queue.reconcile();
  let calls = 0,
    ids = [];
  await queue.runOne(f.cfg, {
    send: async (c, d, id) => {
      calls++;
      ids.push(id);
      assert.match(d.text, /Koinonía/);
      return { ok: false, temporary: true, reason: 'simulated_timeout' };
    },
  });
  let job = await Job.findOne();
  assert.equal(job.state, 'retry');
  await Job.updateOne({ _id: job.id }, { $set: { nextAttemptAt: new Date(0) } });
  await queue.runOne(f.cfg, {
    send: async (c, d, id) => {
      calls++;
      ids.push(id);
      return { ok: true, providerId: 'isolated-provider' };
    },
  });
  assert.equal(calls, 2);
  assert.equal(ids[0], ids[1]);
  assert.equal((await Mail.findOne()).state, 'accepted');
  assert.equal((await f.Invitation.findById(row.id)).response.state, 'awaiting_response');
  await Job.updateOne({ _id: job.id }, { $set: { source: 'provider' } });
  job = await Job.findById(job.id);
  await webhook('email.opened', job).expect(204);
  assert.equal((await f.Invitation.findById(row.id)).response.state, 'awaiting_response');
  await webhook('email.delivered', job).expect(204);
  assert.equal((await Mail.findOne()).state, 'delivered');
  await webhook('email.bounced', job).expect(204);
  assert.equal((await Mail.findOne()).state, 'bounced');
  assert.equal((await Contact.findById(row.contactKey)).deliveryBlocked, true);
});
test('Exclusiones, configuración deshabilitada y cancelación impiden llamadas al transporte', async () => {
  const { row } = await f.seed(admin),
    b = await batch(row);
  await assert.rejects(() =>
    mail.enqueue(b.id, b.version, admin, { ...f.cfg, outreachMail: { enabled: false } }),
  );
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  await queue.reconcile();
  assert.equal(
    await queue.runOne(
      { ...f.cfg, outreachMail: { enabled: false } },
      {
        send: () => {
          throw Error('must not call');
        },
      },
    ),
    false,
  );
  await mail.cancel(b.id, 2, admin);
  let calls = 0;
  await queue.runOne(f.cfg, {
    send: async () => {
      calls++;
      return { ok: true };
    },
  });
  assert.equal(calls, 0);
  assert.equal((await f.Invitation.findById(row.id)).delivery.state, 'cancelled');
});
test('Recordatorios: cooldown, máximo dos, respuesta y no contacto en ficha fusionada', async () => {
  const { row, church } = await f.seed(admin),
    b = await batch(row);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  const m = await Mail.findOne();
  await Mail.updateOne(
    { _id: m.id },
    {
      $set: {
        state: 'accepted',
        source: 'provider',
        acceptedAt: new Date(),
        createdAt: new Date(Date.now() - 4 * 86400000),
      },
    },
  );
  const selection = { invitation: row.id, kind: 'institutional', reminder: true };
  assert.ok((await mail.plans([selection], f.cfg)).items[0].reasons.includes('reminder_cooldown'));
  await Mail.updateOne(
    { _id: m.id },
    { $set: { acceptedAt: new Date(Date.now() - 4 * 86400000) } },
  );
  await f.Invitation.updateOne({ _id: row.id }, { $set: { lastLinkIssuedAt: new Date(0) } });
  assert.equal((await mail.plans([selection], f.cfg)).items[0].eligible, true);
  await f.Invitation.updateOne({ _id: row.id }, { $set: { 'response.state': 'received' } });
  assert.ok(
    (await mail.plans([selection], f.cfg)).items[0].reasons.includes('reminder_after_response'),
  );
  await f.Invitation.updateOne(
    { _id: row.id },
    { $set: { 'response.state': 'awaiting_response' } },
  );
  const alias = await f.Church.create({
    identification: { name: 'Alias QA' },
    location: { commune: 'Santiago', coordinates: { type: 'Point', coordinates: [-70, -33] } },
    createdBy: admin._id,
    mergedInto: church._id,
  });
  await Contact.create({
    _id: mail.contactKey(alias.id, row.recipient.email),
    church: alias._id,
    email: row.recipient.email,
    noContact: true,
  });
  assert.ok(
    (await mail.plans([selection], f.cfg)).items[0].reasons.includes(
      'no_contact_or_permanent_delivery_failure',
    ),
  );
});
test('Manual omitido por defecto, texto no filtra evidencia interna y simulación no desbloquea recordatorios', async () => {
  const { row } = await f.seed(admin);
  const a = await mail.plans(
    [{ invitation: row.id, kind: 'institutional', reminder: false }],
    f.cfg,
  );
  assert.ok(!a.items[0].content.text.includes('Manual de apoyo'));
  assert.ok(!a.items[0].content.text.includes('Synthetic isolated fixture'));
  const b = await mail.plans([{ invitation: row.id, kind: 'institutional', reminder: false }], {
    ...f.cfg,
    outreachMail: { enabled: false, manualUrl: 'https://example.test/manual' },
  });
  assert.match(b.items[0].content.text, /https:\/\/example.test\/manual/);
  assert.notEqual(a.digest, b.digest);
});
test('Vencimiento, revocación y rechazo individual bloquean el acceso; rechazo repetido es idempotente', async () => {
  for (const state of ['expired', 'revoked', 'declined']) {
    const user = await f.account(state + '@example.test', 'user'),
      { row, church } = await approved([rep(user.email)], {
        email: 'contact-' + state + '@example.test',
      }),
      raw = await memberLink(row, user.email);
    if (state === 'expired')
      await Member.updateOne({ invitation: row.id }, { $set: { expiresAt: new Date(0) } });
    if (state === 'revoked') {
      const current = await f.Invitation.findById(row.id);
      await f
        .api(
          app,
          'post',
          '/church-outreach-invitations/' + row.id + '/member-revoke',
          { email: user.email, reason: 'Revisión aislada' },
          admin,
          { 'If-Match': '"' + current.version + '"' },
        )
        .expect(200);
    }
    if (state === 'declined') {
      for (let i = 0; i < 2; i++)
        await f
          .api(
            app,
            'post',
            '/church-outreach-members/respond',
            { token: raw, answer: 'decline' },
            user,
          )
          .expect(200);
      assert.equal(
        await Event.countDocuments({ invitation: row.id, action: 'member_declined' }),
        1,
      );
    }
    await f
      .api(app, 'post', '/church-outreach-members/respond', { token: raw, answer: 'accept' }, user)
      .expect(400);
    assert.equal((await f.Church.findById(church.id)).representatives.length, 0);
  }
});
test('Límite de veinte se exige antes de preparar una nueva persona', async () => {
  const owner = await f.account('owner@example.test', 'representative'),
    ids = [owner._id, ...Array.from({ length: 19 }, () => new mongoose.Types.ObjectId())];
  let { row } = await f.seed(admin, {
    representatives: ids,
    representativeRoles: [{ user: owner._id, subrole: 'administrator' }],
  });
  row = await f.submit(app, row, admin, [rep('overflow@example.test', 'editor')]);
  const r = await f.review(app, row, admin, [dec('overflow@example.test', 'editor')]);
  assert.equal(r.status, 409);
  assert.match(r.body.error.message, /20/);
  assert.equal(await Member.countDocuments(), 0);
});
test('Dos revisiones distintas concurrentes no sobrescriben la primera', async () => {
  let { row } = await f.seed(admin);
  row = await f.submit(app, row, admin, [rep('owner@example.test')]);
  const r = await Promise.all(
    [1, 2].map(() => f.review(app, row, admin, [dec('owner@example.test')], randomUUID())),
  );
  assert.deepEqual(r.map((v) => v.status).sort(), [200, 409]);
  assert.equal(await Member.countDocuments(), 1);
});
test('Sesión limitada vencida no registra respuestas y la iglesia no puede reasignarse', async () => {
  const { row } = await f.seed(admin),
    raw = await f.link(app, row, admin),
    r = await f.api(app, 'post', '/church-outreach-access/begin', { token: raw }).expect(200);
  await f
    .api(
      app,
      'post',
      '/church-outreach-access/response',
      { answer: 'wrong_church', churchId: new mongoose.Types.ObjectId().toString() },
      null,
      { 'X-Outreach-Session': r.body.sessionToken },
    )
    .expect(400);
  await Access.updateMany(
    { purpose: 'institutional_session' },
    { $set: { expiresAt: new Date(0) } },
  );
  await f
    .api(app, 'post', '/church-outreach-access/response', { answer: 'no_contact' }, null, {
      'X-Outreach-Session': r.body.sessionToken,
    })
    .expect(400);
  assert.equal((await f.Invitation.findById(row.id)).response.state, 'awaiting_response');
});
test('Recordatorios se limitan a dos y los datos de prueba no bloquean invitaciones', async () => {
  const { row, church } = await f.seed(admin),
    b = await batch(row);
  for (let i = 0; i < 3; i++)
    await Mail.create({
      batch: b.id,
      invitation: row.id,
      church: church.id,
      email: row.recipient.email,
      kind: 'institutional',
      sourceRevision: 'initial',
      reminder: i > 0,
      state: 'accepted',
      source: 'provider',
      logicalKey: 'fixture-' + i,
      jobId: randomUUID(),
      acceptedAt: new Date(Date.now() - 4 * 86400000),
    });
  const p = await mail.plans(
    [{ invitation: row.id, kind: 'institutional', reminder: true }],
    f.cfg,
  );
  assert.ok(p.items[0].reasons.includes('reminder_limit'));
  await f.Church.updateOne({ _id: church.id }, { $set: { 'metadata.testData': true } });
  assert.ok(
    !(
      await mail.plans([{ invitation: row.id, kind: 'institutional', reminder: false }], f.cfg)
    ).items[0].reasons.includes('test_data'),
  );
});
test('Token revocado cancela trabajos; el sexto fallo no se reintenta', async () => {
  const { row } = await f.seed(admin),
    b = await batch(row);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  await queue.reconcile();
  const job = await Job.findOne();
  await Access.updateMany({ invitation: row.id }, { $set: { revokedAt: new Date() } });
  let calls = 0;
  await queue.runOne(f.cfg, {
    send: async () => {
      calls++;
      return { ok: true };
    },
  });
  assert.equal(calls, 0);
  assert.equal((await Job.findById(job.id)).state, 'obsolete');
  const other = await f.seed(admin, { email: 'another@example.test' }),
    b2 = await batch(other.row);
  await mail.enqueue(b2.id, b2.version, admin, f.cfg);
  await queue.reconcile();
  await Job.updateOne({ state: 'pending' }, { $set: { attempts: 5 } });
  await queue.runOne(f.cfg, {
    send: async () => ({ ok: false, temporary: true, reason: 'simulated_timeout' }),
  });
  assert.equal(await Job.countDocuments({ state: 'failed' }), 1);
});
test('Correo individual usa función aprobada, token cifrado y no crea acceso al entregar', async () => {
  const { row } = await approved(),
    b = await batch(row, 'member', 'owner@example.test');
  assert.equal(b.preview.items[0].eligible, true, JSON.stringify(b.preview.items[0].reasons));
  assert.match(b.preview.items[0].content.text, /Representante administrador/);
  await mail.enqueue(b.id, b.version, admin, f.cfg);
  const m = await Mail.findOne().select('+mailOutbox');
  assert.ok(!m.mailOutbox[0].payload.includes('token='));
  await queue.reconcile();
  await queue.runOne(f.cfg, { send: async () => ({ ok: true, providerId: 'individual-fixture' }) });
  assert.equal((await Member.findOne()).state, 'pending');
  assert.equal((await f.Church.findById(row.church)).representatives.length, 0);
});
