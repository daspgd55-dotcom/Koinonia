const crypto = require('node:crypto'),
  Request = require('../models/church-registration.model'),
  Access = require('../models/church-registration-access.model'),
  Event = require('../models/church-registration-event.model'),
  Church = require('../models/church.model'),
  s = require('./account-security.service'),
  queue = require('./mail-queue.service'),
  { HttpError } = require('../utils/errors');
const fail = (message, code = 'REGISTRATION_CONFLICT') => new HttpError(409, code, message),
  norm = (x) =>
    String(x || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ''),
  escape = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
async function event(row, action, session, extra = {}) {
  await Event.create([{ request: row._id, action, ...extra }], { session });
}
async function ticket(row, kind, email, session, participant) {
  const raw = crypto.randomBytes(32).toString('hex'),
    expiresAt = new Date(Date.now() + (kind === 'session' ? 2 : 24) * 3600000);
  const [entry] = await Access.create(
    [{ request: row._id, kind, email, participant, hash: s.hash(raw), expiresAt }],
    { session },
  );
  return { raw, entry };
}
async function authorize(raw, kind, session) {
  if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw))
    throw new HttpError(401, 'INVALID_LINK', 'El enlace venció o no es válido.');
  const token = await Access.findOne({
    hash: s.hash(raw),
    kind,
    expiresAt: { $gt: new Date() },
  }).session(session || null);
  if (!token) throw new HttpError(401, 'INVALID_LINK', 'El enlace venció o ya fue utilizado.');
  const row = await Request.findById(token.request).session(session || null);
  if (!row || row.anonymizedAt)
    throw new HttpError(401, 'INVALID_LINK', 'El enlace ya no está disponible.');
  return { row, token };
}
async function validMailGuard(g) {
  const a = await Access.findOne({ _id: g.access, hash: g.hash, expiresAt: { $gt: new Date() } });
  if (!a) return false;
  const row = await Request.findById(a.request);
  if (!row || row.noContact || row.anonymizedAt) return false;
  if (a.participant) {
    const p = row.representatives.id(a.participant);
    return row.status === 'approved' && !!p && !p.noContact && p.invitationStatus === 'pending';
  }
  return (
    row.applicant.email === a.email && (a.kind !== 'confirm' || row.status === 'pending_email')
  );
}
async function prepareMail(req, row, kind, email, session, participant) {
  if (row.noContact) throw fail('Se solicitó no recibir más comunicaciones.');
  s.mailReady(req.app.locals.config);
  const { raw, entry } = await ticket(row, kind, email, session, participant),
    link =
      req.app.locals.config.mail.appUrl +
      '/#/inscribe-tu-iglesia?' +
      (kind === 'invite' ? 'invite' : 'token') +
      '=' +
      raw;
  const subject =
      kind === 'invite'
        ? 'Invitación a colaborar con tu iglesia en Koinonía'
        : 'Tu inscripción de iglesia en Koinonía',
    text =
      kind === 'invite'
        ? `Se propone tu participación en ${row.church.name}. Revisa la función, acepta con una cuenta de este mismo correo o rechaza la invitación. Confirmar no sustituye la revisión administrativa. Enlace válido por 24 horas:\n${link}`
        : `Consulta tu inscripción de ${row.church.name}. El enlace vence en 24 horas y requiere una acción explícita:\n${link}\nSi no lo solicitaste, puedes ignorarlo.`;
  const guard = {
    registration: true,
    access: String(entry._id),
    hash: s.hash(raw),
    expiresAt: entry.expiresAt,
  };
  if (queue.enabled(req.app.locals.config)) {
    await Request.updateOne(
      { _id: row._id },
      { $push: { mailOutbox: queue.entry(req.app.locals.config, email, subject, text, guard) } },
      { session },
    );
    return { queued: true };
  }
  return { email, subject, text, guard };
}
async function prepareAdminNotice(req, row, session) {
  const cfg = req.app.locals.config, email = 'koinoniapp@gmail.com';
  const subject = 'Nueva inscripción de iglesia en Koinonía';
  const text = [
    'Se recibió una nueva solicitud de inscripción.',
    'Iglesia: ' + row.church.name,
    'Referencia: ' + row.reference,
    'La solicitud está disponible para revisión.',
    'Revisar en administración: ' + cfg.mail.appUrl + '/#/administracion/inscripciones',
  ].join('\n');
  if (!queue.enabled(cfg)) return { email, subject, text };
  await Request.updateOne({ _id: row._id }, {
    $push: { mailOutbox: queue.entry(cfg, email, subject, text) },
  }, { session });
  return null;
}
async function deliverAdminNotice(req, notice, rowId) {
  if (!notice) return;
  try { await s.send(req, notice.email, notice.subject, notice.text); }
  catch { console.error('REGISTRATION_ADMIN_NOTICE_FAILED', String(rowId)); }
}
async function deliver(req, rowId, message, participant) {
  if (!message) return 'not_requested';
  let delivery = message.queued ? 'queued' : 'sent';
  if (!message.queued) {
    if (!(await validMailGuard(message.guard))) return 'cancelled';
    try {
      await s.send(req, message.email, message.subject, message.text);
    } catch {
      delivery = 'failed';
    }
  }
  await Request.updateOne(
    { _id: rowId, ...(participant ? { 'representatives._id': participant } : {}) },
    { $set: { [participant ? 'representatives.$.delivery' : 'confirmation.delivery']: delivery } },
  );
  return delivery;
}
async function cancelQueued(row, session) {
  await require('../models/mail-job.model').updateMany(
    { registrationRequest: row._id, state: { $in: ['pending', 'retry', 'processing'] } },
    {
      $set: {
        state: 'obsolete',
        failure: 'registration_contact_stopped',
        purgeAt: new Date(Date.now() + 86400000),
      },
      $unset: { payload: 1, owner: 1, leaseUntil: 1 },
    },
    { session },
  );
}
function publicView(row) {
  return {
    reference: row.reference,
    status: row.status,
    church: row.church,
    applicant: {
      name: row.applicant.name,
      email: row.applicant.email,
      relationship: row.applicant.relationship,
      confirmed: !!row.applicant.confirmedAt,
    },
    comments: row.comments,
    publicMessage: row.publicMessage,
    representatives: row.representatives.map((p) => ({
      email: p.email,
      proposedSubrole: p.proposedSubrole,
      invitationStatus: p.invitationStatus,
      confirmationStatus: p.confirmationStatus,
    })),
    version: row.version,
    noContact: row.noContact,
    privacyRequests: row.privacyRequests.map((p) => ({
      kind: p.kind,
      requestedAt: p.requestedAt,
      resolvedAt: p.resolvedAt,
      resolution: p.resolution,
    })),
    createdAt: row.createdAt,
  };
}
// Keep street numbers and unit identifiers. Only discard recognized locality suffixes.
function streetAddress(value, location = {}) {
  const parts = String(value || '').split(',').map(part => part.trim()).filter(Boolean);
  const locality = new Set([location.commune, location.city, 'Chile', 'Región Metropolitana',
    'Región Metropolitana de Santiago', 'Metropolitana'].filter(Boolean).map(norm));
  while (parts.length > 1) {
    const suffix = parts.at(-1).replace(/\b\d{7}\b/g, '').trim();
    if (suffix && !locality.has(norm(suffix))) break;
    parts.pop();
  }
  return parts.join(' ').replace(/(\d)\s+\d{7}$/, '$1')
    .replace(/^av(?:da|enida)?\.?\s+/i, 'Avenida ')
    .replace(/\s+(?:n[°º]|nro\.?)\s*(?=\d)/gi, ' ').trim();
}
async function candidates(row, q) {
  const clauses = q
    ? [
        'identification.name',
        'location.address',
        'location.commune',
        'contact.website',
        'contact.instagram',
        'contact.facebook',
      ].map((k) => ({ [k]: new RegExp(escape(q), 'i') }))
    : [
        { 'identification.name': new RegExp(escape(row.church.name), 'i') },
        { 'location.commune': new RegExp('^' + escape(row.church.commune) + '$', 'i') },
        ...[row.church.website, ...row.church.socialLinks]
          .filter(Boolean)
          .flatMap((v) =>
            ['contact.website', 'contact.instagram', 'contact.facebook', 'contact.youtube'].map(
              (k) => ({ [k]: v }),
            ),
          ),
      ];
  // A full pasted address may include the postcode or commune on only one side.
  const street = streetAddress(q || row.church.address, row.church);
  if (/\d/.test(street)) {
    const words = street.split(/\s+/).map(word => word === 'Avenida' ? 'av(?:enida|da)?\\.?' : escape(word));
    clauses.push({ 'location.address': new RegExp(words.join('\\s+') + '(?![a-z0-9])', 'i') });
  }
  const found = await Church.find({ $or: clauses })
    .select(
      'identification location.address location.commune location.city contact active metadata mergedInto representatives representativeRoles importInfo.batchId verification.source updatedAt',
    )
    .sort({ 'metadata.dataStatus': 1, _id: 1 })
    .limit(100)
    .lean();
  return found
    .map((c) => {
      const signals = [],
        differences = [];
      if (norm(c.identification.name) === norm(row.church.name)) signals.push('Nombre coincidente');
      if (c.location?.address && norm(streetAddress(c.location.address, c.location)) === norm(streetAddress(row.church.address, row.church)))
        signals.push('Dirección coincidente');
      else if (c.location?.address)
        differences.push('Dirección diferente: revisar traslado o sede');
      if (norm(c.location?.commune) === norm(row.church.commune))
        signals.push('Comuna coincidente');
      const urls = [row.church.website, ...row.church.socialLinks].filter(Boolean).map(norm);
      if (Object.values(c.contact || {}).some((v) => urls.includes(norm(v))))
        signals.push('Enlace institucional coincidente');
      return {
        ...c,
        signals,
        differences,
        confidence:
          signals.includes('Enlace institucional coincidente') || signals.length >= 3
            ? 'strong'
            : 'possible',
      };
    })
    .sort((a, b) => b.signals.length - a.signals.length);
}
async function primary(id, session) {
  let c;
  const visited = new Set();
  while (id) {
    if (visited.has(String(id))) throw fail('La cadena de fichas fusionadas es inválida.');
    visited.add(String(id));
    c = await Church.findById(id).session(session || null);
    if (!c) throw fail('La ficha ya no existe.');
    if (!c.mergedInto) break;
    id = c.mergedInto;
  }
  if (c?.metadata?.testData) throw fail('No vincules una inscripción real a datos de prueba.');
  return c;
}
module.exports = {
  cancelQueued,
  norm,
  fail,
  event,
  ticket,
  authorize,
  prepareMail,
  prepareAdminNotice,
  deliverAdminNotice,
  deliver,
  publicView,
  candidates,
  primary,
  validMailGuard,
};
