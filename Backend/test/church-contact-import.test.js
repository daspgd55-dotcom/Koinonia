const { test, before, after } = require('node:test'),
  assert = require('node:assert/strict'),
  svc = require('../src/services/church-contact-import.service'),
  f = require('./helpers/outreach-fixture');
let env, admin, church;
before(async () => {
  env = await f.start();
  admin = await f.account();
  ({ church } = await f.seed(admin, { name: 'Iglesia del Encuentro' }));
  await require('../src/models/church-contact-import.model').init();
});
after(async () => {
  if (env) await env.stop();
});
test('nombres repetidos no se resuelven por un contacto compartido; diferencias quedan visibles', () => {
  const c = {
    _id: '1',
    identification: { name: ' Iglesia del Encuentro ' },
    contact: {
      email: 'old@example.org',
      phone: '+56 9 1234 5678',
      instagram: 'https://www.instagram.com/iglesia/',
    },
    location: { commune: 'Santiago' },
  };
  const rows = [
    {
      row: 2,
      name: 'iglesia del encuentro',
      email: 'new@example.org',
      phone: '912345678',
      instagram: 'https://instagram.com/iglesia',
    },
  ];
  const r = svc.matchRows(rows, [c])[0];
  assert.equal(r.status, 'matched');
  assert.equal(r.candidates[0].comparison.find((c) => c.field === 'email').state, 'different');
  assert.equal(r.candidates[0].comparison.find((c) => c.field === 'phone').state, 'match');
  assert.equal(r.candidates[0].comparison.find((c) => c.field === 'instagram').state, 'match');
  assert.equal(svc.matchRows(rows, [c, { ...c, _id: '2' }])[0].status, 'ambiguous');
  assert.equal(
    svc.matchRows([{ ...rows[0], name: 'Iglesia del Encuentros' }], [c])[0].status,
    'not_found',
  );
  assert.equal(svc.matchRows([...rows, { ...rows[0], row: 3 }], [c])[1].status, 'duplicate');
  assert.equal(svc.matchRows(rows, [{ ...c, mergedInto: '2' }])[0].status, 'merged');
});
test('sin correo conserva asociación, correo inválido se identifica y varios correos se separan', () => {
  const c = { _id: '1', identification: { name: 'A' } };
  const r = svc.matchRows(
    [{ row: 2, name: 'A', email: 'A@example.org; b@example.org; malo; A@example.org' }],
    [c],
  )[0];
  assert.deepEqual(r.recipients, ['a@example.org', 'b@example.org', 'malo']);
  assert.deepEqual(r.invalidEmails, ['malo']);
  assert.equal(svc.matchRows([{ row: 2, name: 'A' }], [c])[0].status, 'matched');
});
test('API exige admin, vista previa no escribe, confirmación repetida es idempotente y no emite enlaces', async () => {
  const input = {
      source: 'contactos.xlsx · Hoja 1',
      rows: [{ row: 2, name: church.identification.name, email: 'new@example.org' }],
    },
    Batch = require('../src/models/church-contact-import.model'),
    Access = require('../src/models/church-outreach-access.model'),
    Invitation = require('../src/models/church-outreach-invitation.model');
  await f.api(env.app, 'post', '/church-contact-imports/preview', input).expect(401);
  const member = await f.account('member@example.test', 'user');
  await f.api(env.app, 'post', '/church-contact-imports/preview', input, member).expect(403);
  const prior = await Invitation.countDocuments(),
    original = JSON.stringify(await f.Church.findById(church.id).lean());
  const preview = await f
    .api(env.app, 'post', '/church-contact-imports/preview', input, admin)
    .expect(200);
  assert.equal(await Batch.countDocuments(), 0);
  assert.equal(preview.body.rows[0].status, 'matched');
  const body = { ...input, digest: preview.body.digest, selectedRows: [2] },
    one = await f.api(env.app, 'post', '/church-contact-imports/confirm', body, admin).expect(200),
    two = await f.api(env.app, 'post', '/church-contact-imports/confirm', body, admin).expect(200);
  assert.equal(one.body.id, two.body.id);
  assert.equal(await Batch.countDocuments(), 1);
  assert.equal(await Access.countDocuments(), 0);
  assert.equal(await Invitation.countDocuments(), prior);
  assert.equal(JSON.stringify(await f.Church.findById(church.id).lean()), original);
  await f
    .api(
      env.app,
      'post',
      '/church-contact-imports/confirm',
      { ...body, selectedRows: [999] },
      admin,
    )
    .expect(400);
  const fresh = { ...input, source: 'otro.xlsx' },
    p = await f.api(env.app, 'post', '/church-contact-imports/preview', fresh, admin).expect(200);
  await f.Church.updateOne({ _id: church.id }, { $set: { 'contact.phone': '123456789' } });
  await f
    .api(
      env.app,
      'post',
      '/church-contact-imports/confirm',
      { ...fresh, digest: p.body.digest, selectedRows: [2] },
      admin,
    )
    .expect(409);
  await f.api(env.app, 'get', '/church-contact-imports', undefined, admin).expect(200);
});

test('resolver actualiza campos elegidos y crea iglesia con asociación atómica e idempotente', async () => {
  const input = {
    source: 'resolver.xlsx',
    rows: [
      { row: 7, name: church.identification.name, email: 'nuevo@example.org', phone: '912345678' },
    ],
  };
  const p = await f
      .api(env.app, 'post', '/church-contact-imports/preview', input, admin)
      .expect(200),
    candidate = p.body.rows[0].candidates[0];
  const body = {
    source: input.source,
    row: input.rows[0],
    mode: 'update',
    churchId: church.id,
    fingerprint: candidate.fingerprint,
    fields: ['phone'],
  };
  const before = await f.Church.findById(church.id).lean();
  const result = await f
    .api(env.app, 'post', '/church-contact-imports/resolve', body, admin)
    .expect(200);
  const updated = await f.Church.findById(church.id).lean();
  assert.equal(updated.contact.phone, '912345678');
  assert.equal(updated.contact.email, before.contact.email);
  const again = await f
    .api(env.app, 'post', '/church-contact-imports/resolve', body, admin)
    .expect(200);
  assert.equal(result.body.id, again.body.id);
  await f
    .api(env.app, 'post', '/church-contact-imports/resolve', { ...body, fields: ['email'] }, admin)
    .expect(409);
  const row = {
      row: 8,
      name: 'Iglesia nueva real de prueba aislada',
      commune: 'Santiago',
      email: 'nueva@example.org',
    },
    source = 'crear.xlsx';
  const preview = await f
    .api(env.app, 'post', '/church-contact-imports/preview', { source, rows: [row] }, admin)
    .expect(200);
  const create = {
    source,
    row,
    mode: 'create',
    fields: ['email', 'commune'],
    digest: preview.body.digest,
    latitude: -33.4,
    longitude: -70.6,
  };
  await f
    .api(
      env.app,
      'post',
      '/church-contact-imports/resolve',
      { ...create, latitude: undefined },
      admin,
    )
    .expect(400);
  const created = await f
    .api(env.app, 'post', '/church-contact-imports/resolve', create, admin)
    .expect(200);
  const repeat = await f
    .api(env.app, 'post', '/church-contact-imports/resolve', create, admin)
    .expect(200);
  assert.equal(created.body.churchId, repeat.body.churchId);
  const c = await f.Church.findById(created.body.churchId);
  assert.equal(c.active, false);
  assert.equal(c.metadata.dataStatus, 'draft');
  assert.equal(c.contact.email, 'nueva@example.org');
  const batch = await require('../src/models/church-contact-import.model').findById(
    created.body.id,
  );
  assert.deepEqual([...batch.associations[0].recipients], ['nueva@example.org']);
  assert.equal(String(batch.associations[0].church), c.id);
  const bad = {
    ...create,
    source: 'invalid.xlsx',
    row: { ...row, name: 'No guardar' },
    latitude: Infinity,
  };
  await f.api(env.app, 'post', '/church-contact-imports/resolve', bad, admin).expect(400);
  assert.equal(await f.Church.countDocuments({ 'identification.name': 'No guardar' }), 0);
});

test('campa�a deduplica asociaciones y reserva Make sin correo Resend', async () => {
  const Import = require('../src/models/church-contact-import.model'),
    svc = require('../src/services/church-campaign.service'),
    Invitation = require('../src/models/church-outreach-invitation.model');
  await f.Church.updateOne({ _id: church.id }, { $set: { 'metadata.testData': true } });
  const batches = await Import.find();
  const ids = batches.map((b) => b.id),
    p = await svc.preview(ids),
    rows = p.rows.filter((r) => r.eligible);
  assert.ok(rows.length);
  assert.ok(rows.some((r) => r.churchId === church.id && r.testData));
  const result = await svc.prepare(
    {
      imports: ids,
      digest: p.digest,
      keys: rows.map((r) => r.key),
      reviewed: rows.map((r) => r.key),
    },
    admin,
  );
  assert.equal(result.count, rows.length);
  const row = await Invitation.findById(result.ids[0]);
  assert.equal(row.initialChannel, 'make');
  const preview = await require('../src/services/church-outreach-mail.service').plans(
    [{ invitation: row.id, kind: 'institutional', reminder: false }],
    f.cfg,
  );
  assert.ok(preview.items[0].reasons.includes('reserved_for_make'));
  const again = await svc.preview(ids);
  assert.equal(again.rows.filter((r) => r.eligible).length, 0);
});

test('cola Make cifra enlace, conserva token en reintentos y admite solicitud de renovaci�n sin exponerlo', async () => {
  const Message = require('../src/models/church-make-message.model'),
    Access = require('../src/models/church-outreach-access.model'),
    svc = require('../src/services/church-make-queue.service');
  await Message.init();
  const message = await Message.findOne({ state: 'pending' });
  assert.ok(message);
  await svc.prepare(message.id, f.cfg);
  const first = await Message.findById(message.id).select('+payload');
  assert.equal(first.state, 'prepared');
  assert.ok(!first.payload.includes('token='));
  assert.ok(!first.payload.includes('@'));
  await svc.prepare(message.id, f.cfg);
  const second = await Message.findById(message.id).select('+payload');
  assert.equal(first.payload, second.payload);
  assert.equal(String(first.access), String(second.access));
  const content = require('../src/services/mail-queue.service').open(
      first.payload,
      first.payloadId,
      f.cfg,
    ),
    token = content.text.match(/token=([a-f0-9]{64})/)[1];
  assert.ok(!(await svc.renew(token)).message.includes(token));
  assert.equal(await Message.countDocuments({ kind: 'renewal' }), 0);
  await Access.updateOne(
    { _id: first.access },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  await Message.updateOne({ _id: first.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await svc.renew(token);
  await svc.renew(token);
  assert.equal(await Message.countDocuments({ kind: 'renewal', invitation: first.invitation }), 1);
  const listed = await f.api(env.app, 'get', '/church-make-messages', undefined, admin).expect(200);
  assert.ok(!JSON.stringify(listed.body).includes(first.payload));
  const renewals = await f
    .api(env.app, 'get', '/church-make-messages?kind=renewal&page=1', undefined, admin)
    .expect(200);
  assert.equal(renewals.body.total, 1);
  assert.equal(renewals.body.data[0].kind, 'renewal');
  assert.equal(typeof renewals.body.data[0].invitation, 'string');
  assert.equal(renewals.body.data[0].invitation, renewals.body.data[0].invitationDetails._id);
  assert.ok(renewals.body.data[0].invitationDetails.recipient.email);
  assert.ok(renewals.body.data[0].invitationDetails.church.identification.name);
  assert.equal(renewals.body.data[0].payload, undefined);
  assert.equal(renewals.body.data[0].reservationHash, undefined);
  await f.api(env.app, 'get', '/church-make-messages?page=0', undefined, admin).expect(400);
});

test('Make autentica, reserva sin duplicar, autoriza una vez y confirma idempotentemente', async () => {
  const svc = require('../src/services/make-outreach.service'),
    Message = require('../src/models/church-make-message.model'),
    crypto = require('node:crypto');
  env.app.locals.config.makeOutreach = {
    enabled: true,
    keyHash: crypto.createHash('sha256').update('isolated-make-key').digest('hex'),
  };
  await f.api(env.app, 'post', '/integrations/make/outreach/claim', {}).expect(401);
  const a = await svc.claim(f.cfg);
  assert.equal(a.messages.length, 1);
  const m = a.messages[0],
    input = { dispatchId: m.dispatchId, reservationToken: m.reservationToken };
  const other = await svc.claim(f.cfg);
  assert.ok(other.messages.every((x) => x.dispatchId !== m.dispatchId));
  assert.equal((await svc.check({ ...input, reservationToken: '0'.repeat(64) })).allowed, false);
  assert.equal((await svc.check(input)).allowed, true);
  assert.equal((await svc.check(input)).allowed, false);
  const result = { ...input, status: 'accepted', providerId: 'gmail-isolated' };
  assert.equal((await svc.result(result)).state, 'accepted');
  assert.equal((await svc.result(result)).state, 'accepted');
  assert.equal((await Message.findById(m.dispatchId)).state, 'accepted');
  const r = await f
    .api(env.app, 'post', '/integrations/make/outreach/claim', {}, null, {
      'X-Make-Key': 'isolated-make-key',
    })
    .expect(200);
  assert.ok(r.body.messages.every((x) => x.dispatchId !== m.dispatchId));
});

test('renovacion de enlace usado registra el bloqueo por otro envio sin duplicarlo', async () => {
  const Message = require('../src/models/church-make-message.model'),
    Access = require('../src/models/church-outreach-access.model'),
    svc = require('../src/services/church-make-queue.service'),
    crypto = require('node:crypto');
  const message = await Message.findOne({ state: 'accepted' }),
    token = crypto.randomBytes(32).toString('hex');
  const access = await Access.create({
    invitation: message.invitation,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    purpose: 'institutional_link',
    expiresAt: new Date(Date.now() + 60000),
    consumedAt: new Date(),
  });
  await Message.create({
    invitation: message.invitation,
    key: 'test-pending-renewal',
    kind: 'initial',
    state: 'pending',
  });
  const result = await svc.renew(token);
  assert.equal(result.recorded, true);
  const request = await Message.findOne({ key: 'renewal:' + access.id });
  assert.equal(request.kind, 'renewal');
  assert.equal(request.state, 'blocked');
  assert.ok(request.reason);
  await svc.renew(token);
  assert.equal(await Message.countDocuments({ key: 'renewal:' + access.id }), 1);
  await svc.prepare(request.id, f.cfg);
  assert.equal((await Message.findById(request.id)).state, 'prepared');
  assert.equal((await Message.findOne({ key: 'test-pending-renewal' })).state, 'cancelled');
  const blocked = await Message.create({
    invitation: message.invitation,
    key: 'another-blocked',
    kind: 'renewal',
    state: 'blocked',
  });
  await Message.create({
    invitation: message.invitation,
    key: 'reserved-other',
    kind: 'initial',
    state: 'reserved',
  });
  await assert.rejects(
    () => svc.prepare(blocked.id, f.cfg),
    (e) => e.code === 'DELIVERY_REVIEW_REQUIRED',
  );
});

test('papelera solo admite ciclos cerrados y restaurar conserva cierre e historial', async () => {
  const base = require('../src/services/church-outreach.service'),
    Event = require('../src/models/church-outreach-event.model'),
    { row } = await f.seed(admin, { name: 'Papelera aislada', email: 'trash@example.test' }),
    url = '/church-outreach-invitations/' + row.id + '/trash',
    headers = { 'If-Match': '"' + row.version + '"' };
  await f.api(env.app, 'post', url, { restore: false }).expect(401);
  await f.api(env.app, 'post', url, { restore: false }, admin, headers).expect(409);
  const closed = await base.act(
    row.id,
    row.version,
    { action: 'close', reason: 'Prueba de papelera' },
    admin,
  );
  const trashed = await f
    .api(env.app, 'post', url, { restore: false }, admin, {
      'If-Match': '"' + closed.version + '"',
    })
    .expect(200);
  assert.ok(trashed.body.data.trashedAt);
  const inbox = await f
    .api(env.app, 'get', '/church-outreach-invitations/inbox?q=Papelera', undefined, admin)
    .expect(200);
  assert.equal(inbox.body.total, 0);
  const trash = await f
    .api(
      env.app,
      'get',
      '/church-outreach-invitations/inbox?trash=true&q=Papelera',
      undefined,
      admin,
    )
    .expect(200);
  assert.equal(trash.body.total, 1);
  await f.api(env.app, 'post', url, { restore: true }, admin, headers).expect(409);
  const restored = await f
    .api(env.app, 'post', url, { restore: true }, admin, {
      'If-Match': '"' + trashed.body.data.version + '"',
    })
    .expect(200);
  assert.equal(restored.body.data.lifecycle, 'closed');
  assert.equal(restored.body.data.active, false);
  assert.ok(!restored.body.data.trashedAt);
  assert.equal(
    await Event.countDocuments({ invitation: row.id, action: { $in: ['trashed', 'restored'] } }),
    2,
  );
});

test('preparacion masiva selecciona inicial cancelada y papelera evita envios', async () => {
  const { row } = await f.seed(admin, { email: 'bulk-trash@example.test', name: 'Bulk aislado' }),
    Invitation = require('../src/models/church-outreach-invitation.model'),
    Message = require('../src/models/church-make-message.model'),
    svc = require('../src/services/church-make-queue.service');
  await Invitation.collection.updateOne({ _id: row._id }, { $set: { initialChannel: 'make' } });
  const m = await Message.create({
    invitation: row.id,
    key: 'bulk-initial',
    kind: 'initial',
    state: 'cancelled',
  });
  const candidates = await f
    .api(env.app, 'get', '/church-make-messages/preparable', undefined, admin)
    .expect(200);
  assert.ok(candidates.body.ids.includes(m.id));
  await f.api(env.app, 'post', '/church-make-messages/' + m.id + '/prepare', {}, admin).expect(200);
  assert.equal((await Message.findById(m.id)).state, 'prepared');
  await f
    .api(env.app, 'post', '/church-make-messages/' + m.id + '/trash', { restore: false }, admin)
    .expect(200);
  const hidden = await Message.findById(m.id).select('+payload');
  assert.equal(hidden.state, 'cancelled');
  assert.ok(hidden.trashedAt);
  assert.ok(!hidden.payload);
  assert.equal(await svc.canPrepare(hidden), false);
  await f.api(env.app, 'post', '/church-make-messages/' + m.id + '/prepare', {}, admin).expect(409);
  const trash = await f
    .api(env.app, 'get', '/church-make-messages?trash=true', undefined, admin)
    .expect(200);
  assert.ok(trash.body.data.some((x) => x._id === m.id));
  await f
    .api(env.app, 'post', '/church-make-messages/' + m.id + '/trash', { restore: true }, admin)
    .expect(200);
  assert.equal(await svc.canPrepare(await Message.findById(m.id)), true);
  await Invitation.updateOne({ _id: row.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await f.api(env.app, 'post', '/church-make-messages/' + m.id + '/prepare', {}, admin).expect(409);
});

test('campana permite otro ciclo tras cerrar o enviar a papelera sin omitir no contacto', async () => {
  const campaign = require('../src/services/church-campaign.service'),
    base = require('../src/services/church-outreach.service'),
    Import = require('../src/models/church-contact-import.model'),
    Invitation = require('../src/models/church-outreach-invitation.model');
  const batches = await Import.find(),
    ids = batches.map((b) => b.id),
    first = await campaign.preview(ids),
    candidate = first.rows.find((r) => r.email === 'new@example.org');
  assert.ok(candidate);
  assert.equal(candidate.eligible, false);
  let row = await Invitation.findOne({
    church: candidate.churchId,
    'recipient.email': candidate.email,
    active: true,
  });
  row = await base.act(
    row.id,
    row.version,
    { action: 'close', reason: 'Nuevo ciclo de prueba' },
    admin,
  );
  let plan = await campaign.preview(ids);
  assert.equal(plan.rows.find((r) => r.key === candidate.key).eligible, true);
  await f
    .api(
      env.app,
      'post',
      '/church-outreach-invitations/' + row.id + '/trash',
      { restore: false },
      admin,
      { 'If-Match': '"' + row.version + '"' },
    )
    .expect(200);
  plan = await campaign.preview(ids);
  assert.equal(plan.rows.find((r) => r.key === candidate.key).eligible, true);
  const created = await campaign.prepare(
    { imports: ids, digest: plan.digest, keys: [candidate.key], reviewed: [candidate.key] },
    admin,
  );
  assert.equal(created.count, 1);
  assert.notEqual(created.ids[0], row.id);
  assert.ok(await Invitation.findById(row.id));
  plan = await campaign.preview(ids);
  assert.equal(plan.rows.find((r) => r.key === candidate.key).eligible, false);
  const fresh = await Invitation.findById(created.ids[0]);
  await base.act(fresh.id, fresh.version, { action: 'no_contact', reason: 'No contactar' }, admin);
  plan = await campaign.preview(ids);
  assert.ok(plan.rows.find((r) => r.key === candidate.key).reasons.includes('Contacto detenido'));
});
