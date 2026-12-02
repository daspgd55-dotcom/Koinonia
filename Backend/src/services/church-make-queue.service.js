const { randomBytes } = require('node:crypto'),
  Message = require('../models/church-make-message.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  Access = require('../models/church-outreach-access.model'),
  Church = require('../models/church.model'),
  base = require('./church-outreach.service'),
  mail = require('./church-outreach-mail.service'),
  queue = require('./mail-queue.service'),
  { hash } = require('./account-security.service'),
  { HttpError } = require('../utils/errors');
function canRefreshRegistrationTarget(row, registration, church, target) {
  const reviewedVersion = registration?.identityReview?.targetVersion,
    reviewedAt = row.targetReview?.reviewedAt?.getTime?.() || new Date(row.targetReview?.reviewedAt || 0).getTime(),
    approvedAt = new Date(registration?.approval?.at || 0).getTime();
  return !!(
    row.registration &&
    registration?.status === 'approved' &&
    registration.approval?.mode === 'existing' &&
    registration.approval?.churchId &&
    String(registration.approval.churchId) === String(row.church) &&
    row.targetReview?.state === 'confirmed' &&
    Number.isInteger(reviewedVersion) &&
    row.targetReview.churchVersion === reviewedVersion &&
    church.metadata?.version === reviewedVersion + 1 &&
    reviewedAt > 0 &&
    approvedAt >= reviewedAt &&
    target.state === 'available'
  );
}
async function refreshRegistrationTarget(row, registration, target, session) {
  row.targetReview = {
    state: 'confirmed',
    fingerprint: target.fingerprint,
    churchVersion: target.churchVersion,
    name: target.name,
    active: target.active,
    teamSize: target.teamSize,
    reviewedBy: registration.approval.by,
    reviewedAt: registration.approval.at,
    reason: 'Destino sincronizado con la aprobación de la inscripción vinculada.',
  };
  row.version++;
  row.updatedBy = registration.approval.by;
  await row.save({ session });
  await require('../models/church-outreach-event.model').create(
    [
      {
        invitation: row._id,
        actor: registration.approval.by,
        actorType: 'admin',
        action: 'target_reviewed',
        from: 'confirmed',
        to: 'confirmed',
        reason: 'Destino sincronizado con la aprobación de la inscripción vinculada.',
        invitationVersion: row.version,
        churchVersion: target.churchVersion,
      },
    ],
    { session },
  );
}
async function eligible(row, session, lock = true) {
  if (
    !row ||
    row.trashedAt ||
    row.initialChannel !== 'make' ||
    row.lifecycle !== 'ready' ||
    row.expiresAt <= new Date() ||
    row.noContact?.requested ||
    !['awaiting_response', 'needs_clarification'].includes(row.response.state)
  )
    return false;
  const registration = row.registration ? await base.linkedRegistration(row, session) : null;
  if (row.registration && !registration) return false;
  const c = await Church.findById(row.church).session(session).lean();
  if (!c || c.mergedInto || (await mail.suppressed(row.church, row.recipient.email, session)))
    return false;
  const target = await base.inspectTarget(row.church, session),
    contact = lock
      ? await base.lockContact(row, session)
      : await require('../models/church-outreach-contact.model')
          .findById(row.contactKey)
          .session(session);
  if (row.registration && target.state === 'available' && target.dataStatus === 'draft') {
    if (contact?.noContact || row.targetReview?.state !== 'confirmed') return false;
    if (target.fingerprint === row.targetReview.fingerprint) return true;
    const refreshable = canRefreshRegistrationTarget(row, registration, c, target);
    if (refreshable && session) await refreshRegistrationTarget(row, registration, target, session);
    return refreshable;
  }
  const refreshable = canRefreshRegistrationTarget(row, registration, c, target);
  if (refreshable) {
    if (session) await refreshRegistrationTarget(row, registration, target, session);
    return true;
  }
  return base.readiness(row, target, contact).preparationReady;
}
async function prepare(id, cfg) {
  if (!cfg.mailQueue || !cfg.mail?.appUrl || !/^https:\/\//.test(cfg.mail.appUrl))
    throw new HttpError(
      409,
      'QUEUE_CONFIG',
      'Configura el cifrado de cola y el origen HTTPS del frontend',
    );
  const templates = require('./church-outreach-mail-templates');
  return Message.db.transaction(async (session) => {
    const m = await Message.findById(id).session(session);
    if (!m) throw new HttpError(404, 'NOT_FOUND', 'Mensaje no encontrado');
    const row = await Invitation.findById(m.invitation).session(session);
    if (m.trashedAt)
      throw new HttpError(
        409,
        'MESSAGE_TRASHED',
        'Restaura el mensaje desde la papelera antes de prepararlo.',
      );
    if (!(await eligible(row, session)))
      throw new HttpError(
        409,
        'INVITATION_UNAVAILABLE',
        'No se puede preparar: el ciclo venció, está cerrado, requiere revisión o el contacto está detenido. Abre la invitación para revisar su estado.',
      );
    if (
      m.state === 'prepared' &&
      (m.expiresAt <= new Date() ||
        !(await Access.exists({
          _id: m.access,
          revokedAt: null,
          consumedAt: null,
          expiresAt: { $gt: new Date() },
        }).session(session)))
    ) {
      m.state = 'cancelled';
      m.payload = undefined;
      m.reason = 'Mensaje vencido o enlace no disponible';
      await m.save({ session });
      return m;
    }
    if (['pending', 'blocked', 'cancelled'].includes(m.state)) {
      const others = await Message.find({ invitation: row._id, _id: { $ne: m._id } }).session(
        session,
      );
      if (
        others.some(
          (x) =>
            ['reserved', 'uncertain'].includes(x.state) ||
            (x.state === 'accepted' && x.resultAt >= m.createdAt),
        )
      )
        throw new HttpError(
          409,
          'DELIVERY_REVIEW_REQUIRED',
          'Revisa Gmail: hay un envío reservado, incierto o aceptado después de esta solicitud. No se preparó otro correo.',
        );
      await Message.updateMany(
        { invitation: row._id, _id: { $ne: m._id }, state: { $in: ['pending', 'prepared'] } },
        {
          $set: { state: 'cancelled', reason: 'Reemplazado por la renovación solicitada' },
          $unset: { payload: 1 },
        },
        { session },
      );
      m.state = 'pending';
      m.reason = undefined;
    }
    if (m.state === 'prepared' && m.templateVersion === templates.version) return m;
    if (m.state === 'prepared') {
      m.state = 'pending';
      m.payload = undefined;
    }
    if (m.state !== 'pending')
      throw new HttpError(
        409,
        'MESSAGE_NOT_PREPARABLE',
        'Este mensaje ya fue enviado o requiere revisar su entrega en Gmail.',
      );
    const raw = randomBytes(32).toString('hex'),
      expiresAt = new Date(Math.min(Date.now() + 7 * 86400000, row.expiresAt.getTime()));
    await Access.updateMany(
      { invitation: row._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session },
    );
    const [access] = await Access.create(
      [{ invitation: row._id, tokenHash: hash(raw), purpose: row.registration ? 'registration_link' : 'institutional_link', expiresAt }],
      { session },
    );
    const church = await Church.findById(row.church).session(session),
      content = templates.render({
        stage: row.registration && m.kind === 'initial' ? 'registration' : undefined,
        kind: m.kind === 'renewal' ? 'renewal' : 'institutional',
        church: row.registration
          ? { identification: { name: (await base.linkedRegistration(row, session))?.church?.name }, location: church.location }
          : church,
        source: row.contactSource.kind,
        link: cfg.mail.appUrl.replace(/\/$/, '') + '/#/invitacion-iglesia?token=' + raw,
        reminder: false,
      });
    const entry = queue.entry(
      cfg,
      row.recipient.email,
      content.subject,
      content.text,
      { expiresAt },
      content.html,
    );
    m.payload = entry.payload;
    m.payloadId = entry.id;
    m.templateVersion = templates.version;
    m.expiresAt = entry.expiresAt;
    m.access = access._id;
    m.state = 'prepared';
    await m.save({ session });
    row.lastLinkIssuedAt = new Date();
    row.version++;
    await row.save({ session });
    return m;
  });
}
const unavailable = {
  recorded: false,
  message:
    'No se puede renovar este enlace. Contacta a quien te invitó para revisar la invitación.',
};
async function renew(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return unavailable;
  return Message.db.transaction(async (session) => {
    const access = await Access.findOne({
      tokenHash: hash(token),
      purpose: 'institutional_link',
      revokedAt: null,
    }).session(session);
    if (!access) return unavailable;
    if (access.expiresAt > new Date() && !access.consumedAt)
      return {
        recorded: false,
        message: 'Este enlace todavía está vigente. Pulsa Comenzar para continuar.',
      };
    const row = await Invitation.findById(access.invitation).session(session);
    if (!(await eligible(row, session))) return unavailable;
    const key = 'renewal:' + access.id,
      prior = await Message.findOne({ key }).session(session);
    if (prior)
      return {
        recorded: true,
        message: prior.reason || 'Solicitud Enviada. Espere a que le envíen otra vez el enlace',
      };
    const existing = await Message.findOne({
      invitation: row._id,
      state: { $in: ['pending', 'prepared', 'reserved', 'uncertain'] },
      $or: [
        { state: { $in: ['reserved', 'uncertain'] } },
        { expiresAt: { $gt: new Date() } },
        { expiresAt: { $exists: false } },
      ],
    }).session(session);
    const reason = existing
      ? 'Solicitud registrada: ya existe un mensaje pendiente o en revisión. El administrador revisará el estado de esta invitación.'
      : undefined;
    await Message.create(
      [
        {
          key,
          invitation: row._id,
          kind: 'renewal',
          state: existing ? 'blocked' : 'pending',
          reason,
        },
      ],
      { session },
    );
    const church = await Church.findById(row.church).select('identification.name').session(session).lean();
    return {
      recorded: true,
      message: reason || 'Solicitud Enviada. Espere a que le envíen otra vez el enlace',
      ...(!prior && {
        adminNotice: {
          subject: 'Solicitud de renovación de enlace · ' + (church?.identification?.name || 'Iglesia'),
          lines: ['Se solicitó renovar el enlace de invitación institucional.',
            'Iglesia: ' + (church?.identification?.name || 'Iglesia sin nombre'),
            'Correo de contacto: ' + row.recipient.email,
            'El mensaje se agregó a la cola Make para revisión.'],
        },
      }),
    };
  });
}
async function canPrepare(m) {
  if (m.trashedAt || !['pending', 'blocked', 'cancelled'].includes(m.state)) return false;
  const row = await Invitation.findById(m.invitation);
  if (!(await eligible(row, null, false))) return false;
  return !(await Message.exists({
    invitation: m.invitation,
    _id: { $ne: m._id },
    $or: [
      { state: { $in: ['reserved', 'uncertain'] } },
      { state: 'accepted', resultAt: { $gte: m.createdAt } },
    ],
  }));
}
async function canPrepareMany(messages, session = null) {
  const candidates = messages.filter(
    (m) => !m.trashedAt && ['pending', 'blocked', 'cancelled'].includes(m.state),
  );
  if (!candidates.length) return new Map();
  const invitationIds = [...new Set(candidates.map((m) => String(m.invitation)))],
    rows = await Invitation.find({ _id: { $in: invitationIds } })
      .session(session)
      .lean(),
    rowById = new Map(rows.map((r) => [String(r._id), r]));
  const churchIds = [...new Set(rows.map((r) => String(r.church)))],
    contactIds = [...new Set(rows.map((r) => r.contactKey))],
    emailPairs = rows.map((r) => ({ church: String(r.church), email: r.recipient.email }));
  let churches, contacts, blocked, conflicts;
  if (session) {
    churches = await Church.find({ _id: { $in: churchIds } })
      .select(
        'identification.name location active metadata mergedInto representatives representativeRoles updatedAt __v',
      )
      .session(session)
      .lean();
    contacts = await require('../models/church-outreach-contact.model')
      .find({ _id: { $in: contactIds } })
      .select('_id noContact')
      .session(session)
      .lean();
    blocked = await mail.suppressedMany(emailPairs, session);
    conflicts = await Message.find({
      invitation: { $in: invitationIds },
      $or: [{ state: { $in: ['reserved', 'uncertain'] } }, { state: 'accepted' }],
    })
      .select('invitation _id state resultAt createdAt')
      .session(session)
      .lean();
  } else
    [churches, contacts, blocked, conflicts] = await Promise.all([
      Church.find({ _id: { $in: churchIds } })
        .select(
          'identification.name location active metadata mergedInto representatives representativeRoles updatedAt __v',
        )
        .lean(),
      require('../models/church-outreach-contact.model')
        .find({ _id: { $in: contactIds } })
        .select('_id noContact')
        .lean(),
      mail.suppressedMany(emailPairs),
      Message.find({
        invitation: { $in: invitationIds },
        $or: [{ state: { $in: ['reserved', 'uncertain'] } }, { state: 'accepted' }],
      })
        .select('invitation _id state resultAt createdAt')
        .lean(),
    ]);
  const churchById = new Map(churches.map((c) => [String(c._id), c])),
    contactById = new Map(contacts.map((c) => [c._id, c])),
    blockedMap = blocked,
    conflictByInvitation = new Map();
  for (const x of conflicts) {
    const key = String(x.invitation),
      arr = conflictByInvitation.get(key) || [];
    arr.push(x);
    conflictByInvitation.set(key, arr);
  }
  const result = new Map(),
    now = new Date();
  for (const m of candidates) {
    const row = rowById.get(String(m.invitation)),
      church = row && churchById.get(String(row.church)),
      contact = row && contactById.get(row.contactKey),
      registration = row?.registration ? await base.linkedRegistration(row, session) : null,
      target = church && !church.mergedInto ? base.targetFromChurch(church) : null,
      other = (conflictByInvitation.get(String(m.invitation)) || []).some(
        (x) =>
          String(x._id) !== String(m._id) &&
          (x.state === 'reserved' || x.state === 'uncertain' || x.resultAt >= m.createdAt),
      );
    const registrationRefreshable = !!(
        row && church && target && registration && !contact?.noContact &&
        canRefreshRegistrationTarget(row, registration, church, target)
      ),
      ordinarilyReady = !!(
        row && church && target && !contact?.noContact && !blockedMap.get(String(row.church) + '|' + row.recipient.email) &&
        (row.registration && church.metadata?.dataStatus === 'draft'
          ? row.targetReview?.state === 'confirmed' && row.targetReview?.fingerprint === target.fingerprint
          : base.readiness(row, target, contact).preparationReady)
      ),
      ok =
        !!row &&
        row.initialChannel === 'make' &&
        (!row.registration || !!registration) &&
        row.lifecycle === 'ready' &&
        row.expiresAt > now &&
        !row.trashedAt &&
        !row.noContact?.requested &&
        ['awaiting_response', 'needs_clarification'].includes(row.response?.state) &&
        !!church &&
        !church.mergedInto &&
        !contact?.noContact &&
        !blockedMap.get(String(row.church) + '|' + row.recipient.email) &&
        (ordinarilyReady || registrationRefreshable) &&
        !other;
    result.set(String(m._id), ok);
  }
  return result;
}
module.exports = { prepare, renew, eligible, canPrepare, canPrepareMany };
