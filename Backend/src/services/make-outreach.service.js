const { randomBytes } = require('node:crypto'),
  Message = require('../models/church-make-message.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  Access = require('../models/church-outreach-access.model'),
  Church = require('../models/church.model'),
  Contact = require('../models/church-outreach-contact.model'),
  Member = require('../models/church-outreach-member.model'),
  outreachMail = require('./church-outreach-mail.service'),
  queue = require('./mail-queue.service'),
  base = require('./church-make-queue.service'),
  targeting = require('./church-outreach.service'),
  { hash } = require('./account-security.service'),
  { HttpError } = require('../utils/errors');
const conflict = () => new HttpError(409, 'RESERVATION_UNAVAILABLE', 'Reserva no disponible');
async function valid(m, session) {
  const row = await Invitation.findById(m.invitation).session(session);
  if (m.kind === 'member') {
    const Member = require('../models/church-outreach-member.model'),
      Church = require('../models/church.model'),
      mail = require('./church-outreach-mail.service');
    const member = await Member.findById(m.member).select('+tokenHash').session(session),
      church = member && (await Church.findById(member.church).session(session));
    return (
      !m.trashedAt &&
      m.expiresAt > new Date() &&
      !!row?.active &&
      row.expiresAt > new Date() &&
      !row.noContact?.requested &&
      !!member?.active &&
      member.state === 'pending' &&
      member.expiresAt > new Date() &&
      member.tokenHash === m.memberTokenHash &&
      row.proposedRepresentatives.some(
        (p) => p.email === member.email && p.reviewState === 'approved',
      ) &&
      !(await mail.suppressed(member.church, member.email, session)) &&
      !(await mail.suppressed(member.church, row.recipient.email, session)) &&
      !!church &&
      !church.mergedInto
    );
  }
  return (
    !m.trashedAt &&
    m.expiresAt > new Date() &&
    (await base.eligible(row, session)) &&
    !!(await Access.exists({
      _id: m.access,
      revokedAt: null,
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    }).session(session))
  );
}
async function validMany(messages, session) {
  const now = new Date(),
    invitationIds = [...new Set(messages.map((m) => String(m.invitation)))],
    rows = await Invitation.find({ _id: { $in: invitationIds } })
      .session(session)
      .lean(),
    rowById = new Map(rows.map((r) => [String(r._id), r])),
    memberIds = messages.filter((m) => m.kind === 'member' && m.member).map((m) => m.member),
    members = memberIds.length
      ? await Member.find({ _id: { $in: memberIds } })
          .select('+tokenHash')
          .session(session)
          .lean()
      : [],
    memberById = new Map(members.map((m) => [String(m._id), m])),
    churchIds = [
      ...new Set([...rows.map((r) => String(r.church)), ...members.map((m) => String(m.church))]),
    ],
    churches = await Church.find({ _id: { $in: churchIds } })
      .select(
        'identification.name location active metadata mergedInto representatives representativeRoles updatedAt __v',
      )
      .session(session)
      .lean(),
    churchById = new Map(churches.map((c) => [String(c._id), c])),
    contactIds = [...new Set(rows.map((r) => r.contactKey))],
    contacts = contactIds.length
      ? await Contact.find({ _id: { $in: contactIds } })
          .select('_id noContact')
          .session(session)
          .lean()
      : [],
    contactById = new Map(contacts.map((c) => [c._id, c]));
  const pairs = [];
  for (const m of messages) {
    const row = rowById.get(String(m.invitation)),
      member = memberById.get(String(m.member));
    if (row)
      pairs.push({ church: String(member?.church || row.church), email: row.recipient.email });
    if (m.kind === 'member' && member)
      pairs.push({ church: String(member.church), email: member.email });
  }
  const suppressed = await outreachMail.suppressedMany(pairs, session),
    accessIds = messages.filter((m) => m.kind !== 'member' && m.access).map((m) => m.access),
    accesses = accessIds.length
      ? await Access.find({
          _id: { $in: accessIds },
          revokedAt: null,
          consumedAt: null,
          expiresAt: { $gt: now },
        })
          .select('_id')
          .session(session)
          .lean()
      : [],
    accessSet = new Set(accesses.map((a) => String(a._id))),
    validIds = new Set();
  for (const m of messages) {
    const row = rowById.get(String(m.invitation));
    if (m.trashedAt || m.expiresAt <= now || !row) continue;
    if (m.kind === 'member') {
      const member = memberById.get(String(m.member)),
        church = member && churchById.get(String(member.church));
      if (
        row.active &&
        row.expiresAt > now &&
        !row.noContact?.requested &&
        member?.active &&
        member.state === 'pending' &&
        member.expiresAt > now &&
        member.tokenHash === m.memberTokenHash &&
        row.proposedRepresentatives.some(
          (p) => p.email === member.email && p.reviewState === 'approved',
        ) &&
        !suppressed.get(String(member.church) + '|' + member.email) &&
        !suppressed.get(String(member.church) + '|' + row.recipient.email) &&
        !!church &&
        !church.mergedInto
      )
        validIds.add(String(m._id));
    } else {
      const church = churchById.get(String(row.church)),
        contact = contactById.get(row.contactKey),
        ready =
          church &&
          !church.mergedInto &&
          (row.registration && church.metadata?.dataStatus === 'draft'
            ? row.targetReview?.state === 'confirmed' && row.targetReview.fingerprint === targeting.targetFromChurch(church).fingerprint
            : targeting.readiness(row, targeting.targetFromChurch(church), contact).preparationReady);
      if (
        (!row.registration || await targeting.linkedRegistration(row, session)) &&
        row.initialChannel === 'make' &&
        row.lifecycle === 'ready' &&
        row.expiresAt > now &&
        !row.noContact?.requested &&
        ['awaiting_response', 'needs_clarification'].includes(row.response?.state) &&
        ready &&
        !suppressed.get(String(row.church) + '|' + row.recipient.email) &&
        accessSet.has(String(m.access))
      )
        validIds.add(String(m._id));
    }
  }
  return validIds;
}
async function claim(cfg, { membersOnly = false } = {}) {
  const kindFilter = membersOnly ? { kind: 'member' } : { kind: { $ne: 'member' } };
  await Message.updateMany(
    { state: 'reserved', reservedUntil: { $lte: new Date() } },
    { $set: { state: 'uncertain', reason: 'Reserva vencida: comprobar Gmail antes de reenviar' } },
  );
  const pending = await Message.findOne({ trashedAt: null, state: 'pending', ...kindFilter }).sort({
    createdAt: 1,
  });
  if (pending)
    try {
      await base.prepare(pending.id, cfg);
    } catch (e) {
      if (e.code !== 'INVITATION_UNAVAILABLE') throw e;
      await Message.updateOne(
        { _id: pending.id, state: 'pending' },
        { $set: { state: 'cancelled', reason: e.message }, $unset: { payload: 1 } },
      );
    }
  const currentTemplateVersion = require('./church-outreach-mail-templates').version,
    stalePrepared = await Message.findOne({
      trashedAt: null,
      state: 'prepared',
      ...kindFilter,
      templateVersion: { $ne: currentTemplateVersion },
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: 1 });
  if (stalePrepared)
    try {
      await base.prepare(stalePrepared.id, cfg);
    } catch (e) {
      if (e.code !== 'INVITATION_UNAVAILABLE') throw e;
      await Message.updateOne(
        { _id: stalePrepared.id, state: 'prepared' },
        { $set: { state: 'cancelled', reason: e.message }, $unset: { payload: 1 } },
      );
    }
  return Message.db.transaction(async (session) => {
    const now = new Date(),
      rows = await Message.find({
        trashedAt: null,
        state: 'prepared',
        expiresAt: { $gt: now },
        ...kindFilter,
      })
        .sort({ createdAt: 1, _id: 1 })
        .limit(150)
        .select('+payload +memberTokenHash')
        .session(session),
      messages = [],
      validIds = await validMany(rows, session),
      ops = [];
    for (const m of rows) {
      if (!validIds.has(String(m._id))) {
        ops.push({
          updateOne: {
            filter: { _id: m._id, state: 'prepared' },
            update: {
              $set: {
                state: 'cancelled',
                reason: 'El ciclo, el contacto o el acceso ya no está disponible',
              },
              $unset: { payload: 1, memberTokenHash: 1 },
            },
          },
        });
        continue;
      }
      let content;
      try {
        content = queue.open(m.payload, m.payloadId, cfg);
      } catch (error) {
        console.error('MAKE_OUTREACH_PAYLOAD_OPEN_FAILED', String(m._id), error.name);
        throw new HttpError(
          503,
          'MAKE_QUEUE_PAYLOAD_UNAVAILABLE',
          'No se pudo leer un mensaje cifrado de la cola. Revisa la clave de cifrado configurada en el backend.',
        );
      }
      const token = randomBytes(32).toString('hex'),
        reservedUntil = new Date(Date.now() + 60 * 60000);
      ops.push({
        updateOne: {
          filter: { _id: m._id, state: 'prepared', expiresAt: { $gt: now } },
          update: { $set: { state: 'reserved', reservationHash: hash(token), reservedUntil } },
        },
      });
      messages.push({
        dispatchId: m.id,
        reservationToken: token,
        to: content.email,
        subject: content.subject,
        text: content.text,
        html: content.html || content.text,
        expiresAt: reservedUntil,
      });
    }
    if (ops.length) {
      const result = await Message.bulkWrite(ops, { session, ordered: true });
      if (result.matchedCount !== ops.length) throw conflict();
    }
    return { messages };
  });
}
async function check(input) {
  return Message.db.transaction(async (session) => {
    const m = await Message.findOne({
      _id: input.dispatchId,
      reservationHash: hash(input.reservationToken),
    })
      .select('+memberTokenHash')
      .session(session);
    if (!m || m.state !== 'reserved' || m.reservedUntil <= new Date() || m.checkedAt)
      return { allowed: false };
    if (!(await valid(m, session))) {
      m.state = 'cancelled';
      m.payload = undefined;
      await m.save({ session });
      return { allowed: false };
    }
    m.checkedAt = new Date();
    await m.save({ session });
    return { allowed: true };
  });
}
async function result(input) {
  return Message.db.transaction(async (session) => {
    const m = await Message.findOne({
      _id: input.dispatchId,
      reservationHash: hash(input.reservationToken),
    }).session(session);
    if (!m) throw conflict();
    if (m.resultAt) {
      if (m.state !== input.status || m.providerId !== (input.providerId || undefined))
        throw conflict();
      return { recorded: true, state: m.state };
    }
    if (!['reserved', 'uncertain'].includes(m.state) || !m.checkedAt) throw conflict();
    m.state = input.status;
    m.providerId = input.providerId;
    m.resultAt = new Date();
    m.payload = undefined;
    m.memberTokenHash = undefined;
    await m.save({ session });
    if (input.status === 'accepted')
      await Invitation.updateOne(
        { _id: m.invitation },
        {
          $set: {
            'delivery.state': 'accepted',
            'delivery.providerId': input.providerId,
            'delivery.updatedAt': new Date(),
          },
        },
      ).session(session);
    return { recorded: true, state: m.state };
  });
}
module.exports = {
  claim,
  claimMembers: (cfg) => claim(cfg, { membersOnly: true }),
  check,
  result,
  validMany,
};
