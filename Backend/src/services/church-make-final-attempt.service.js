const Message = require('../models/church-make-message.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  Church = require('../models/church.model'),
  queue = require('./church-make-queue.service'),
  { HttpError } = require('../utils/errors');
const originalKey = /^initial:[a-f0-9]{24}$/;
const conflict = (code, message) => new HttpError(409, code, message);
async function candidates() {
  const originals = await Message.find({
      kind: 'initial',
      key: originalKey,
      trashedAt: null,
      state: { $in: ['accepted', 'failed', 'uncertain', 'reserved'] },
    })
      .select('_id invitation state resultAt')
      .sort({ resultAt: -1, _id: -1 })
      .lean(),
    accepted = originals.filter((m) => m.state === 'accepted'),
    finals = accepted.length
      ? await Message.find({ key: { $in: accepted.map((m) => 'initial:final:' + String(m._id)) } })
          .select('invitation')
          .lean()
      : [],
    attempted = new Set(finals.map((m) => String(m.invitation))),
    fresh = accepted.filter((m) => !attempted.has(String(m.invitation))),
    now = new Date(),
    eligible = await queue.canPrepareMany(
      fresh.map((m) => ({
        _id: m._id,
        invitation: m.invitation,
        kind: 'initial',
        state: 'pending',
        createdAt: now,
      })),
    ),
    selected = fresh.filter((m) => eligible.get(String(m._id))),
    ids = selected.map((m) => m.invitation),
    invitations = ids.length
      ? await Invitation.find({ _id: { $in: ids } })
          .select('_id recipient.email church')
          .lean()
      : [],
    churchIds = [...new Set(invitations.map((i) => String(i.church)))],
    churches = churchIds.length
      ? await Church.find({ _id: { $in: churchIds } })
          .select('identification.name')
          .lean()
      : [],
    invitationById = new Map(invitations.map((i) => [String(i._id), i])),
    churchById = new Map(churches.map((c) => [String(c._id), c]));
  return {
    items: selected.map((m) => {
      const invitation = invitationById.get(String(m.invitation)),
        church = invitation && churchById.get(String(invitation.church));
      return {
        id: String(m._id),
        invitationId: String(m.invitation),
        email: invitation?.recipient?.email || '',
        churchName: church?.identification?.name || 'Ficha no disponible',
        acceptedAt: m.resultAt || null,
      };
    }),
    counts: {
      accepted: accepted.length,
      eligible: selected.length,
      alreadyAttempted: attempted.size,
      notCurrentlyEligible: fresh.length - selected.length,
      failed: originals.filter((m) => m.state === 'failed').length,
      uncertain: originals.filter((m) => m.state === 'uncertain').length,
      inProgress: originals.filter((m) => m.state === 'reserved').length,
    },
  };
}
async function create(ids) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 500 ||
    new Set(ids.map(String)).size !== ids.length
  )
    throw new HttpError(
      400,
      'INVALID_SELECTION',
      'Selecciona entre 1 y 500 invitaciones sin duplicados.',
    );
  return Message.db.transaction(async (session) => {
    const originals = await Message.find({
      _id: { $in: ids },
      kind: 'initial',
      key: originalKey,
      state: 'accepted',
      trashedAt: null,
    })
      .select('_id invitation')
      .session(session)
      .lean();
    if (originals.length !== ids.length)
      throw conflict(
        'FINAL_ATTEMPT_CHANGED',
        'La selección cambió. Actualiza la lista de invitaciones enviadas.',
      );
    const keys = originals.map((m) => 'initial:final:' + String(m._id)),
      prior = await Message.find({ key: { $in: keys } })
        .select('key')
        .session(session)
        .lean();
    if (prior.length)
      throw conflict(
        'FINAL_ATTEMPT_EXISTS',
        'Algunas invitaciones ya tienen un último intento en cola. Actualiza la lista.',
      );
    const now = new Date(),
      plan = await queue.canPrepareMany(
        originals.map((m) => ({
          _id: m._id,
          invitation: m.invitation,
          kind: 'initial',
          state: 'pending',
          createdAt: now,
        })),
        session,
      );
    if (originals.some((m) => !plan.get(String(m._id))))
      throw conflict(
        'FINAL_ATTEMPT_NOT_ELIGIBLE',
        'Algunas iglesias respondieron, cerraron su ciclo o requieren revisión. Actualiza la selección.',
      );
    const docs = await Message.insertMany(
      originals.map((m, i) => ({
        key: keys[i],
        invitation: m.invitation,
        kind: 'initial',
        state: 'pending',
        reason:
          'Último intento de invitación inicial; requiere preparación administrativa antes de Make.',
      })),
      { session, ordered: true },
    );
    return { count: docs.length, ids: docs.map((m) => String(m._id)) };
  });
}
module.exports = { candidates, create };
