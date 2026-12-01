const { Types } = require('mongoose'),
  Event = require('../models/event.model'),
  Church = require('../models/church.model'),
  svc = require('../services/event.service'),
  { visible } = require('../services/church.service'),
  v = require('../validation/schemas'),
  { HttpError } = require('../utils/errors'),
  { expectedVersion } = require('../utils/resource-version');
const oid = (x) => new Types.ObjectId(v.parse(v.id, x)),
  fail = (code, message) => new HttpError(409, code, message);
const page = v.z.strictObject({
  direction: v.z.enum(['received', 'sent']).default('received'),
  eventId: v.id.optional(),
  churchId: v.id.optional(),
  page: v.z.coerce.number().int().min(1).max(10000).default(1),
  limit: v.z.coerce.number().int().min(1).max(50).default(20),
});
async function publicEvent(id) {
  const [e] = await Event.aggregate([{ $match: { _id: oid(String(id)) } }, ...svc.publicStages()]);
  return e;
}
const eligible = (e) => e && e.eventStatus === 'scheduled' && new Date(e.startsAt) > new Date();
const history = (req, action, audienceChurchId) => ({
  _id: new Types.ObjectId(),
  action,
  actor: req.user._id,
  actorName: req.user.name || req.user.username || 'Representante',
  actorRole: req.user.role,
  at: new Date(),
  audienceChurchId,
});
const audit = (c) =>
  (c.history || []).map((h) => ({
    action: h.action,
    actor: h.actor,
    actorName: h.actorName,
    actorRole: h.actorRole,
    at: h.at,
  }));
async function ids(user) {
  return user.role === 'admin'
    ? Church.find({}).distinct('_id')
    : user.role === 'representative'
      ? Church.find(require('../services/church-permissions').scope(user, 'content')).distinct(
          '_id',
        )
      : [];
}
async function getEvent(id) {
  const e = await Event.findById(oid(id)).lean();
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'Evento no encontrado');
  return e;
}
exports.list = async (req, res) => {
  const e = await getEvent(req.params.id);
  await svc.parent(req, e.churchId);
  const churches = await Church.find({
    _id: { $in: (e.collaborations || []).map((c) => c.churchId) },
    ...visible,
  })
    .select('identification.name')
    .lean();
  res.set('Cache-Control', 'no-store').json({
    version: e.version,
    canInvite: !!eligible(await publicEvent(e._id)),
    data: (e.collaborations || []).map((c) => ({
      churchId: c.churchId,
      churchName:
        churches.find((x) => String(x._id) === String(c.churchId))?.identification.name ||
        'Iglesia no disponible públicamente',
      status: c.status,
      history: audit(c),
    })),
  });
};
exports.invite = async (req, res) => {
  const { churchId } = v.parse(v.z.strictObject({ churchId: v.id }), req.body),
    version = expectedVersion(req),
    e = await getEvent(req.params.id);
  await svc.parent(req, e.churchId);
  if (String(e.churchId) === churchId)
    throw new HttpError(400, 'SELF_INVITATION', 'La iglesia propietaria ya organiza el evento.');
  if (!eligible(await publicEvent(e._id)))
    throw fail('EVENT_CLOSED', 'Publica un evento futuro y no cancelado antes de invitar.');
  if (!(await Church.exists({ _id: churchId, ...visible })))
    throw new HttpError(404, 'NOT_FOUND', 'Iglesia invitada no disponible');
  if ((e.collaborations || []).some((c) => String(c.churchId) === churchId))
    throw fail('DUPLICATE_INVITATION', 'Esta iglesia ya tiene una invitación. Revisa su estado.');
  if ((e.collaborations || []).length >= 100)
    throw fail(
      'INVITATION_LIMIT',
      'Este evento alcanzó el límite de 100 iglesias invitadas distintas.',
    );
  const h = history(req, 'invite', oid(churchId));
  const row = await Event.findOneAndUpdate(
    {
      _id: e._id,
      version,
      'collaborations.churchId': { $ne: oid(churchId) },
      $expr: { $lt: [{ $size: { $ifNull: ['$collaborations', []] } }, 100] },
    },
    {
      $push: {
        collaborations: {
          churchId: oid(churchId),
          status: 'pending',
          invitationNoticeId: h._id,
          history: [h],
        },
      },
      $inc: { version: 1 },
      $set: { updatedBy: req.user._id },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (!row)
    throw fail(
      'STALE_VERSION',
      'El evento cambió o alcanzó el límite de 100 invitaciones. Actualiza la lista.',
    );
  res
    .status(201)
    .set('Cache-Control', 'no-store')
    .json({ version: row.version, status: 'pending' });
};
exports.act = async (req, res) => {
  const { action } = v.parse(
      v.z.strictObject({
        action: v.z.enum(['accept', 'reject', 'withdraw_owner', 'withdraw_guest', 'reinvite']),
      }),
      req.body,
    ),
    version = expectedVersion(req),
    e = await getEvent(req.params.id),
    churchId = oid(req.params.churchId),
    c = (e.collaborations || []).find((c) => String(c.churchId) === String(churchId));
  if (!c) throw new HttpError(404, 'NOT_FOUND', 'Invitación no encontrada');
  const owner = ['withdraw_owner', 'reinvite'].includes(action);
  await svc.parent(req, owner ? e.churchId : churchId);
  const allowed = {
    accept: ['pending'],
    reject: ['pending'],
    withdraw_owner: ['pending', 'accepted'],
    withdraw_guest: ['accepted'],
    reinvite: ['rejected', 'withdrawn'],
  };
  if (!allowed[action].includes(c.status))
    throw fail(
      'INVALID_TRANSITION',
      'La invitación ya fue atendida o cambió de estado. Actualiza la lista.',
    );
  if (
    ['accept', 'reinvite'].includes(action) &&
    (!eligible(await publicEvent(e._id)) || !(await Church.exists({ _id: churchId, ...visible })))
  )
    throw fail(
      'EVENT_CLOSED',
      'El evento y la iglesia invitada deben estar públicos; el evento debe ser futuro y no cancelado.',
    );
  const status = {
      accept: 'accepted',
      reject: 'rejected',
      withdraw_owner: 'withdrawn',
      withdraw_guest: 'withdrawn',
      reinvite: 'pending',
    }[action],
    h = history(req, action, owner ? churchId : e.churchId);
  const row = await Event.findOneAndUpdate(
    { _id: e._id, version, collaborations: { $elemMatch: { churchId, status: c.status } } },
    {
      $set: {
        'collaborations.$.status': status,
        ...(action === 'reinvite' ? { 'collaborations.$.invitationNoticeId': h._id } : {}),
        updatedBy: req.user._id,
      },
      $push: { 'collaborations.$.history': h },
      $inc: { version: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (!row)
    throw fail(
      'STALE_VERSION',
      'Otro representante atendió la invitación o el evento cambió. Actualiza la lista.',
    );
  res.set('Cache-Control', 'no-store').json({ version: row.version, status });
};
exports.inbox = async (req, res) => {
  const q = v.parse(page, req.query),
    allowed = await ids(req.user);
  if (q.churchId) await svc.parent(req, q.churchId);
  const targetIds = q.churchId ? [oid(q.churchId)] : allowed;
  const scope =
    q.direction === 'sent'
      ? { churchId: { $in: targetIds } }
      : { 'collaborations.churchId': { $in: targetIds } };
  const [r] = await Event.aggregate([
    { $match: { ...scope, ...(q.eventId ? { _id: oid(q.eventId) } : {}) } },
    { $unwind: '$collaborations' },
    { $match: scope },
    { $sort: { updatedAt: -1, _id: 1 } },
    {
      $facet: {
        data: [{ $skip: (q.page - 1) * q.limit }, { $limit: q.limit }],
        total: [{ $count: 'value' }],
      },
    },
  ]);
  const data = await Promise.all(
    r.data.map(async (e) => {
      const c = e.collaborations,
        church = await Church.findById(c.churchId)
          .select('identification.name active metadata.dataStatus')
          .lean(),
        pub = await publicEvent(e._id);
      return {
        eventId: e._id,
        version: e.version,
        churchId: c.churchId,
        churchName:
          q.direction === 'received' ||
          (church?.active && ['published', 'verified'].includes(church.metadata?.dataStatus))
            ? church?.identification.name || 'Iglesia no disponible'
            : 'Iglesia no disponible públicamente',
        ownerSide: q.direction === 'sent',
        status: c.status,
        history: audit(c),
        canAccept:
          !!eligible(pub) &&
          church?.active &&
          ['published', 'verified'].includes(church.metadata?.dataStatus),
        event: pub ? svc.publicData(pub, pub.parent, pub.organizerDoc, new Date()) : null,
      };
    }),
  );
  res
    .set('Cache-Control', 'no-store')
    .json({ data, pagination: { ...q, total: r.total[0]?.value || 0 } });
};
exports.read = async (req, res) => {
  const id = oid(req.params.id),
    [e] = await Event.aggregate([
      { $match: { 'collaborations.history._id': id } },
      ...svc.publicStages(),
    ]);
  if (!e) return false;
  const c = e.collaborations.find((c) => c.history.some((h) => String(h._id) === String(id))),
    h = c.history.find((h) => String(h._id) === String(id)),
    allowed = await ids(req.user);
  if (!allowed.some((x) => String(x) === String(h.audienceChurchId))) return false;
  await Event.updateOne(
    { _id: e._id },
    { $set: { 'collaborations.$[c].history.$[h].readAt': new Date() } },
    { arrayFilters: [{ 'c.churchId': c.churchId }, { 'h._id': id }] },
  );
  res.set('Cache-Control', 'no-store').json({ ok: true });
  return true;
};
exports.notificationStages = (allowed) => [
  ...svc.publicStages(),
  { $unwind: '$collaborations' },
  { $unwind: '$collaborations.history' },
  { $match: { 'collaborations.history.audienceChurchId': { $in: allowed } } },
  {
    $project: {
      _id: '$collaborations.history._id',
      eventId: '$_id',
      churchId: '$collaborations.history.audienceChurchId',
      churchName: '$title',
      startsAt: 1,
      source: { $literal: 'collaboration' },
      direction: {
        $cond: [
          { $eq: ['$churchId', '$collaborations.history.audienceChurchId'] },
          'sent',
          'received',
        ],
      },
      audience: { $literal: 'staff' },
      at: '$collaborations.history.at',
      read: {
        $or: [
          { $ne: [{ $ifNull: ['$collaborations.history.readAt', null] }, null] },
          {
            $and: [
              { $in: ['$collaborations.history.action', ['invite', 'reinvite']] },
              {
                $or: [
                  { $ne: ['$collaborations.status', 'pending'] },
                  { $ne: ['$collaborations.invitationNoticeId', '$collaborations.history._id'] },
                  { $ne: ['$eventStatus', 'scheduled'] },
                  { $lte: ['$startsAt', new Date()] },
                ],
              },
            ],
          },
        ],
      },
      text: {
        $switch: {
          branches: [
            {
              case: { $in: ['$collaborations.history.action', ['invite', 'reinvite']] },
              then: 'Invitación a colaborar en un evento. Revisa la propuesta.',
            },
            {
              case: { $eq: ['$collaborations.history.action', 'accept'] },
              then: 'Una iglesia aceptó colaborar en el evento.',
            },
            {
              case: { $eq: ['$collaborations.history.action', 'reject'] },
              then: 'Una iglesia rechazó la invitación.',
            },
          ],
          default: {
            $cond: [
              {
                $in: [
                  '$collaborations.history.action',
                  ['event_changed', 'event_cancelled', 'event_rescheduled'],
                ],
              },
              'El organizador actualizó o canceló un evento en el que colaboras. Revisa su estado.',
              'Se retiró una invitación o colaboración. Revisa su estado.',
            ],
          },
        },
      },
    },
  },
];

exports.eventChanges = (req, e, kind) => {
  const push = {},
    arrayFilters = [];
  if (!kind) return { push, arrayFilters };
  (e.collaborations || [])
    .filter((c) => c.status === 'accepted')
    .forEach((c, i) => {
      const key = 'collab' + i;
      push['collaborations.$[' + key + '].history'] = history(req, 'event_' + kind, c.churchId);
      arrayFilters.push({ [key + '.churchId']: c.churchId, [key + '.status']: 'accepted' });
    });
  return { push, arrayFilters };
};
