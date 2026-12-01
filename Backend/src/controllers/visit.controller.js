const Visit = require('../models/visit.model'),
  Church = require('../models/church.model'),
  { Types } = require('mongoose');
const v = require('../validation/schemas'),
  { HttpError } = require('../utils/errors'),
  { visible } = require('../services/church.service'),
  svc = require('../services/visit.service');
const pageSchema = v.z.strictObject({
  page: v.z.coerce.number().int().min(1).max(10000).default(1),
  limit: v.z.coerce.number().int().min(1).max(50).default(20),
});
const event = (audience, kind, text) => ({ audience, kind, text, at: new Date(), readBy: [] });
const staffEventRead = (e, x) =>
  e.readBy.length > 0 ||
  (e.kind === 'new' && x.staffReadBy.length > 0) ||
  (['new', 'rescheduled'].includes(e.kind) && x.status === 'received');
const output = (x) => ({
  _id: x._id,
  church: x.church,
  churchName: x.churchName,
  visitorName: x.visitorName,
  meeting: x.meeting,
  day: x.day,
  time: x.time,
  address: x.address,
  frequencyNotes: x.frequencyNotes,
  startsAt: x.startsAt,
  endsAt: x.endsAt,
  timezone: x.timezone,
  message: x.message,
  requestReply: x.requestReply,
  status: svc.state(x),
  attendance: x.attendance,
  cancelledBy: x.cancelledBy,
  scheduleHistory: x.scheduleHistory,
  version: x.__v,
  createdAt: x.createdAt,
  updates: x.events
    .filter((e) => e.audience === 'visitor' && e.kind !== 'followup')
    .map((e) => ({ text: e.text, at: e.at })),
});
async function publicChurch(id) {
  const c = await Church.findOne({ _id: v.parse(v.id, id), ...visible });
  if (!c) throw new HttpError(404, 'NOT_FOUND', 'Comunidad no disponible');
  return c;
}
async function staffChurches(user, visits = true) {
  return user.role === 'admin'
    ? await Church.find({ active: true }).distinct('_id')
    : user.role === 'representative'
      ? await Church.find({
          active: true,
          ...require('../services/church-permissions').scope(user, visits ? 'visits' : 'content'),
          ...(visits
            ? {
                $or: [
                  { 'visitSettings.accessMode': { $ne: 'selected' } },
                  { 'visitSettings.representativeIds': user._id },
                ],
              }
            : {}),
        }).distinct('_id')
      : [];
}
async function authorized(req, staff = false) {
  const item = await Visit.findById(v.parse(v.id, req.params.id));
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Aviso no encontrado');
  const allowed = staff
    ? (await staffChurches(req.user)).some((id) => String(id) === String(item.church))
    : String(item.visitor) === String(req.user._id);
  if (!allowed) throw new HttpError(404, 'NOT_FOUND', 'Aviso no encontrado');
  return item;
}
async function followups(user) {
  const filter = {
    visitor: user._id,
    status: { $ne: 'cancelled' },
    endsAt: { $lte: new Date() },
    followupSent: false,
    attendance: 'unknown',
  };
  for await (const row of Visit.find(filter).select('_id').lean().cursor())
    await Visit.updateOne(
      { ...filter, _id: row._id },
      {
        $set: { followupSent: true },
        $push: {
          events: event(
            'visitor',
            'followup',
            '¿Pudiste visitar esta comunidad? Puedes indicar si asististe, elegir otra reunión o dejarlo para después.',
          ),
        },
      },
    );
}

exports.options = async (req, res) => {
  const c = await publicChurch(req.params.id);
  res.set('Cache-Control', 'no-store').json({
    enabled: c.firstVisit?.requestsEnabled === true,
    version: c.metadata?.version || 0,
    timezone: 'UTC-03:00',
    data: c.firstVisit?.requestsEnabled ? svc.options(c) : [],
  });
};
exports.create = async (req, res) => {
  const data = v.parse(
      v.z.strictObject({
        optionKey: v.z.string().regex(/^[a-f0-9]{64}$/),
        startsAt: v.z.string().datetime(),
        version: v.z.number().int().min(0),
        message: v.z.string().trim().max(1000).default(''),
        requestReply: v.z.boolean().default(false),
      }),
      req.body,
    ),
    c = await publicChurch(req.params.id);
  if (!c.firstVisit?.requestsEnabled)
    throw new HttpError(
      409,
      'VISITS_DISABLED',
      'La comunidad no recibe avisos de visita por ahora.',
    );
  const option = svc
    .options(c)
    .find((o) => o.optionKey === data.optionKey && o.startsAt === data.startsAt);
  if (!option || data.version !== (c.metadata?.version || 0))
    throw new HttpError(
      409,
      'STALE_SCHEDULE',
      'El horario o la ficha cambió. Actualiza las opciones y confirma nuevamente la fecha.',
    );
  const item = await Visit.create({
    ...option,
    church: c._id,
    churchName: c.identification.name,
    visitor: req.user._id,
    visitorName: req.user.name || req.user.username || 'Visitante',
    visitorIdentity:
      !req.user.answerStates?.spiritualIdentity ||
      req.user.answerStates.spiritualIdentity === 'answered'
        ? req.user.searchContext?.spiritualIdentity || ''
        : '',
    visitorCommune:
      !req.user.answerStates?.commune || req.user.answerStates.commune === 'answered'
        ? req.user.preferences?.commune || ''
        : '',
    ...(await require('../services/visit-mail.service').prepare(req, c)),
    message: data.message,
    requestReply: data.requestReply,
    events: [event('staff', 'new', 'Nuevo aviso de visita.')],
  });
  try {
    await require('../services/visit-mail.service').deliver(req, c, item);
  } catch {
    console.error('VISIT_MAIL_UNCONFIRMED');
  }
  res
    .set('Cache-Control', 'no-store')
    .status(201)
    .json({ data: output(item) });
};
exports.mine = async (req, res) => {
  const q = v.parse(
    pageSchema.extend({
      churchId: v.id.optional(),
      view: v.z.enum(['upcoming', 'history']).default('upcoming'),
    }),
    req.query,
  );
  await followups(req.user);
  const filter = {
    visitor: req.user._id,
    ...(q.churchId ? { church: q.churchId } : {}),
    ...(q.view === 'history'
      ? { $or: [{ status: 'cancelled' }, { endsAt: { $lte: new Date() } }] }
      : { status: { $ne: 'cancelled' }, endsAt: { $gt: new Date() } }),
  };
  const [rows, total] = await Promise.all([
    Visit.find(filter)
      .sort({ startsAt: q.view === 'history' ? -1 : 1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
    Visit.countDocuments(filter),
  ]);
  res
    .set('Cache-Control', 'no-store')
    .json({ data: rows.map(output), pagination: { ...q, total } });
};
exports.manage = async (req, res) => {
  const q = v.parse(
      pageSchema.extend({
        filter: v.z.enum(['all', 'pending', 'week', 'received']).default('all'),
        churchId: v.id.optional(),
        view: v.z.enum(['upcoming', 'history']).default('upcoming'),
      }),
      req.query,
    ),
    ids = await staffChurches(req.user);
  const filter = {
    church: { $in: ids.filter((id) => !q.churchId || String(id) === q.churchId) },
    ...(q.view === 'history'
      ? { $or: [{ status: 'cancelled' }, { endsAt: { $lte: new Date() } }] }
      : { status: { $ne: 'cancelled' }, endsAt: { $gt: new Date() } }),
  };
  if (q.view !== 'history') {
    if (q.filter === 'pending') filter.status = 'sent';
    if (q.filter === 'received') filter.status = 'received';
    if (q.filter === 'week')
      filter.startsAt = { $gte: new Date(), $lte: new Date(Date.now() + 7 * 86400000) };
  }
  const [rows, total] = await Promise.all([
    Visit.find(filter)
      .sort({ startsAt: q.view === 'history' ? -1 : 1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
    Visit.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'no-store').json({
    data: rows.map((x) => {
      const dto = output(x);
      delete dto.attendance;
      return {
        ...dto,
        visitorIdentity: x.visitorIdentity,
        visitorCommune: x.visitorCommune,
        mailStatus: x.mailStatus,
        receivedByName: x.receivedByName,
        receivedAt: x.receivedAt,
        read: x.events.filter((e) => e.audience === 'staff').every((e) => staffEventRead(e, x)),
      };
    }),
    pagination: { ...q, total },
  });
};
exports.update = async (req, res) => {
  const data = v.parse(
      v.z.strictObject({
        action: v.z.enum(['cancel', 'attendance']),
        attendance: v.z.enum(['attended', 'missed', 'dismissed']).optional(),
        version: v.z.number().int().min(0),
      }),
      req.body,
    ),
    item = await authorized(req),
    ended = new Date(item.endsAt) <= new Date();
  let set, push;
  if (data.action === 'cancel') {
    if (item.status === 'cancelled' || ended)
      throw new HttpError(409, 'VISIT_CLOSED', 'Este aviso ya finalizó o fue cancelado.');
    set = { status: 'cancelled', active: false, cancelledBy: 'visitor' };
    push = event('staff', 'cancelled', 'El visitante canceló su aviso.');
  } else {
    if (!ended || item.status === 'cancelled' || !data.attendance)
      throw new HttpError(
        400,
        'INVALID_ATTENDANCE',
        'La asistencia se puede indicar después de finalizar la reunión.',
      );
    set = { attendance: data.attendance, followupSent: true };
  }
  const updated = await Visit.findOneAndUpdate(
    { _id: item._id, __v: data.version },
    {
      $set: set,
      $inc: { __v: 1 },
      ...(push
        ? { $push: { events: push } }
        : { $addToSet: { 'events.$[followup].readBy': req.user._id } }),
    },
    {
      returnDocument: 'after',
      runValidators: true,
      ...(!push
        ? { arrayFilters: [{ 'followup.kind': 'followup', 'followup.audience': 'visitor' }] }
        : {}),
    },
  );
  if (!updated) throw new HttpError(409, 'STALE_VERSION', 'El aviso cambió. Recarga la lista.');
  res.set('Cache-Control', 'no-store').json({ data: output(updated) });
};
exports.staffUpdate = async (req, res) => {
  const data = v.parse(
      v.z.strictObject({
        action: v.z.enum(['read', 'receive', 'change']),
        message: v.z.string().trim().max(1000).optional(),
        version: v.z.number().int().min(0),
      }),
      req.body,
    ),
    item = await authorized(req, true);
  if (data.action === 'read') {
    const r = await Visit.updateOne(
      { _id: item._id, __v: data.version },
      {
        $addToSet: { staffReadBy: req.user._id, 'events.$[staff].readBy': req.user._id },
        $inc: { __v: 1 },
      },
      { arrayFilters: [{ 'staff.audience': 'staff' }] },
    );
    if (!r.modifiedCount)
      throw new HttpError(409, 'STALE_VERSION', 'El aviso cambió. Recarga la lista.');
    return res.json({ ok: true });
  }
  if (
    item.status === 'cancelled' ||
    new Date(item.endsAt) <= new Date() ||
    (data.action === 'receive' && item.status === 'received')
  )
    throw new HttpError(409, 'VISIT_CLOSED', 'Este aviso ya fue atendido, cancelado o finalizó.');
  if (data.action === 'change' && (!data.message || data.message.length < 5))
    throw new HttpError(
      400,
      'MESSAGE_REQUIRED',
      'Explica el cambio o suspensión (mínimo 5 caracteres).',
    );
  const changed = data.action === 'change',
    updated = await Visit.findOneAndUpdate(
      { _id: item._id, __v: data.version },
      {
        $set: {
          events: [
            ...item.events.map((e) => {
              const row = e.toObject();
              if (
                row.audience === 'staff' &&
                !row.readBy.some((id) => String(id) === String(req.user._id))
              )
                row.readBy.push(req.user._id);
              return row;
            }),
            event(
              'visitor',
              changed ? 'changed' : 'received',
              data.message || 'Recibimos tu aviso; te esperamos.',
            ),
          ],
          status: changed ? 'cancelled' : 'received',
          ...(changed
            ? { active: false, cancelledBy: 'church' }
            : {
                receivedByName: req.user.name || req.user.username || 'Representante',
                receivedAt: new Date(),
              }),
        },
        $inc: { __v: 1 },
        $addToSet: { staffReadBy: req.user._id },
      },
      { returnDocument: 'after', runValidators: true },
    );
  if (!updated) throw new HttpError(409, 'STALE_VERSION', 'El aviso cambió. Recarga la lista.');
  res.set('Cache-Control', 'no-store').json({ ok: true });
};
async function notificationScope(user) {
  const ids = await staffChurches(user);
  return {
    $or: [
      { visitor: user._id, 'events.audience': 'visitor' },
      { church: { $in: ids }, 'events.audience': 'staff' },
    ],
  };
}
exports.notifications = async (req, res) => {
  const { unreadOnly, ...q } = v.parse(
    pageSchema.extend({ unreadOnly: v.z.enum(['true', 'false']).default('false') }),
    req.query,
  );
  const pending = unreadOnly === 'true' ? [{ $match: { read: false } }] : [];
  await followups(req.user);
  const ids = await staffChurches(req.user),
    collaborationIds = await staffChurches(req.user, false),
    scope = await notificationScope(req.user),
    match = {
      $or: [
        { visitor: req.user._id, 'events.audience': 'visitor' },
        { church: { $in: ids }, 'events.audience': 'staff' },
      ],
    };
  const read = {
    $cond: [
      { $eq: ['$events.audience', 'staff'] },
      {
        $or: [
          { $gt: [{ $size: { $ifNull: ['$events.readBy', []] } }, 0] },
          {
            $and: [
              { $eq: ['$events.kind', 'new'] },
              { $gt: [{ $size: { $ifNull: ['$staffReadBy', []] } }, 0] },
            ],
          },
          {
            $and: [
              { $eq: ['$status', 'received'] },
              { $in: ['$events.kind', ['new', 'rescheduled']] },
            ],
          },
        ],
      },
      { $in: [req.user._id, { $ifNull: ['$events.readBy', []] }] },
    ],
  };
  const [r] = await Visit.aggregate([
    { $match: scope },
    { $unwind: '$events' },
    { $match: match },
    { $set: { notificationRead: read } },
    {
      $project: {
        _id: '$events._id',
        visitId: '$_id',
        churchName: 1,
        startsAt: 1,
        history: { $or: [{ $eq: ['$status', 'cancelled'] }, { $lte: ['$endsAt', new Date()] }] },
        audience: '$events.audience',
        text: '$events.text',
        kind: '$events.kind',
        at: '$events.at',
        read: '$notificationRead',
      },
    },
    {
      $unionWith: {
        coll: require('../models/event.model').collection.name,
        pipeline: require('../services/event-participation.service').notificationStages(req.user),
      },
    },
    {
      $unionWith: {
        coll: require('../models/event.model').collection.name,
        pipeline: require('./event-collaboration.controller').notificationStages(collaborationIds),
      },
    },
    {
      $unionWith: {
        coll: require('../models/event.model').collection.name,
        pipeline: require('./church-follow.controller').notificationStages(req.user),
      },
    },
    {
      $unionWith: {
        coll: require('../models/friendship.model').collection.name,
        pipeline: require('./social.controller').notificationStages(req.user),
      },
    },
    { $sort: { at: -1, _id: -1 } },
    {
      $facet: {
        data: [...pending, { $skip: (q.page - 1) * q.limit }, { $limit: q.limit }],
        total: [...pending, { $count: 'value' }],
        unread: [{ $match: { read: false } }, { $count: 'value' }],
      },
    },
  ]);
  res.set('Cache-Control', 'no-store').json({
    data: r.data,
    unread: r.unread[0]?.value || 0,
    pagination: { ...q, total: r.total[0]?.value || 0 },
  });
};
exports.readNotification = async (req, res) => {
  if (await require('./social.controller').readNotification(req, res)) return;
  if (await require('./church-follow.controller').read(req, res)) return;
  if (await require('./event-collaboration.controller').read(req, res)) return;
  if (await require('./event-participation.controller').read(req, res)) return;
  const id = v.parse(v.id, req.params.id),
    item = await Visit.findOne({ 'events._id': id });
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Notificación no encontrada');
  const e = item.events.id(id),
    allowed =
      e.audience === 'visitor'
        ? String(item.visitor) === String(req.user._id)
        : (await staffChurches(req.user)).some((x) => String(x) === String(item.church));
  if (!allowed) throw new HttpError(404, 'NOT_FOUND', 'Notificación no encontrada');
  await Visit.updateOne(
    { _id: item._id, 'events._id': new Types.ObjectId(id) },
    { $addToSet: { 'events.$.readBy': req.user._id }, $inc: { __v: 1 } },
  );
  res.set('Cache-Control', 'no-store').json({ ok: true });
};

exports.reschedule = async (req, res) => {
  const data = v.parse(
      v.z.strictObject({
        optionKey: v.z.string().regex(/^[a-f0-9]{64}$/),
        startsAt: v.z.string().datetime(),
        churchVersion: v.z.number().int().min(0),
        version: v.z.number().int().min(0),
      }),
      req.body,
    ),
    item = await authorized(req);
  if (item.status === 'cancelled' || item.startsAt <= new Date())
    throw new HttpError(409, 'VISIT_CLOSED', 'Solo puedes cambiar una visita que aún no empieza.');
  const c = await publicChurch(String(item.church)),
    option = svc
      .options(c)
      .find((o) => o.optionKey === data.optionKey && o.startsAt === data.startsAt);
  if (
    !c.firstVisit?.requestsEnabled ||
    !option ||
    data.churchVersion !== (c.metadata?.version || 0)
  )
    throw new HttpError(
      409,
      'STALE_SCHEDULE',
      'Los horarios cambiaron. Consulta las opciones nuevamente.',
    );
  if (item.optionKey === option.optionKey && item.startsAt.toISOString() === option.startsAt)
    throw new HttpError(400, 'SAME_SCHEDULE', 'Selecciona otro horario.');
  const updated = await Visit.findOneAndUpdate(
    { _id: item._id, __v: data.version },
    {
      $set: { ...option, status: 'sent', staffReadBy: [] },
      $unset: { receivedByName: 1, receivedAt: 1 },
      $inc: { __v: 1 },
      $push: {
        scheduleHistory: {
          meeting: item.meeting,
          startsAt: item.startsAt,
          endsAt: item.endsAt,
          optionKey: item.optionKey,
          changedAt: new Date(),
        },
        events: event(
          'staff',
          'rescheduled',
          'El visitante cambió su reunión. Revisa la nueva fecha.',
        ),
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (!updated) throw new HttpError(409, 'STALE_VERSION', 'El aviso cambió. Recarga la lista.');
  res.set('Cache-Control', 'no-store').json({ data: output(updated) });
};

exports.churches = async (req, res) => {
  const ids = await staffChurches(req.user);
  res.set('Cache-Control', 'no-store').json({
    data: await Church.find({ _id: { $in: ids } })
      .select('_id identification.name')
      .lean(),
  });
};
