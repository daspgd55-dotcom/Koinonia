const { Types } = require('mongoose'),
  Friend = require('../models/friendship.model'),
  Message = require('../models/message.model'),
  User = require('../models/user.model'),
  Church = require('../models/church.model'),
  Event = require('../models/event.model'),
  v = require('../validation/schemas'),
  { HttpError } = require('../utils/errors'),
  security = require('../services/account-security.service');
const oid = (id) => new Types.ObjectId(v.parse(v.id, id)),
  same = (a, b) => String(a) === String(b),
  member = (user) => ({ $or: [{ a: user }, { b: user }] }),
  dto = (u) => ({
    id: u._id,
    name: u.name || u.username || 'Usuario',
    username: u.username || null,
    avatarUrl: u.avatar?.url || null,
  }),
  respond = (res, data) => res.set('Cache-Control', 'no-store').json(data);
const limit = (req, scope, max, ms = 60000) =>
  security.quota(
    req.app.locals.config,
    'social-' + scope,
    String(req.user?._id || req.ip),
    max,
    ms,
  );
async function owned(req) {
  const f = await Friend.findOne({ _id: oid(req.params.id), ...member(req.user._id) }).lean();
  if (!f) throw new HttpError(404, 'NOT_FOUND', 'Conversación no disponible');
  return f;
}
const peer = (f, user) => (same(f.a, user) ? f.b : f.a);
async function resource(r) {
  if (!r) return null;
  if (r.type === 'church') {
    const c = await Church.findOne({ _id: r.id, ...require('../services/church.service').visible })
      .select('identification.name media')
      .lean();
    const images = (c?.media || []).filter(
        (m) => m.type === 'image' && /^https?:\/\//i.test(m.url || ''),
      ),
      image = images.find((m) => m.category === 'banner') || images[0];
    return c
      ? {
          type: r.type,
          id: r.id,
          title: c.identification.name,
          path: '/iglesia/' + r.id,
          ...(image
            ? { image: { url: image.url, focalX: image.focalX, focalY: image.focalY } }
            : {}),
        }
      : null;
  }
  const [e] = await Event.aggregate([
    { $match: { _id: new Types.ObjectId(r.id) } },
    ...require('../services/event.service').publicStages(),
  ]);
  return e
    ? {
        type: r.type,
        id: r.id,
        title: e.title,
        path: '/evento/' + r.id,
        ...(e.cover?.url && /^https?:\/\//i.test(e.cover.url)
          ? { image: { url: e.cover.url, focalX: e.cover.focalX, focalY: e.cover.focalY } }
          : {}),
      }
    : null;
}
exports.availability = async (req, res) => {
  await limit(req, 'username', 60);
  const { username } = v.parse(
    v.z.strictObject({ username: v.profilePatch.shape.username.unwrap() }),
    req.query,
  );
  respond(res, { data: { username, available: !(await User.exists({ username })) } });
};
exports.search = async (req, res) => {
  await limit(req, 'search', 30);
  const { q } = v.parse(
    v.z.strictObject({
      q: v.z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z][a-z0-9_]{2,23}$/),
    }),
    req.query,
  );
  const blocked = await Friend.find({ ...member(req.user._id), 'blockedBy.0': { $exists: true } })
      .select('a b')
      .lean(),
    exclude = [req.user._id, ...blocked.map((f) => peer(f, req.user._id))];
  const users = await User.find({
    active: true,
    invitationPending: { $ne: true },
    username: { $regex: '^' + q },
    _id: { $nin: exclude },
  })
    .select('name username avatar')
    .sort({ username: 1 })
    .limit(20)
    .lean();
  const ids=users.map(u=>u._id), me=req.user._id;
  const relations=await Friend.find({$or:[{a:me,b:{$in:ids}},{b:me,a:{$in:ids}}],status:{$in:['accepted','pending']}}).select('a b requestedBy status').lean();
  const byPeer=new Map(relations.map(f=>[String(peer(f,me)),{id:f._id,status:f.status,incoming:!same(f.requestedBy,me)}]));
  respond(res,{data:users.map(u=>({...dto(u),relationship:byPeer.get(String(u._id))||null}))});
};
exports.list = async (req, res) => {
  const q = v.parse(
      v.z.strictObject({
        direction:v.z.enum(['incoming','outgoing']).optional(),
        view: v.z.enum(['friends', 'requests', 'history', 'blocked']).default('friends'),
        page: v.z.coerce.number().int().min(1).max(1000).default(1),
      }),
      req.query,
    ),
    filter = {
      ...member(req.user._id),
      ...(q.view === 'blocked'
        ? { blockedBy: req.user._id }
        : {
            'blockedBy.0': { $exists: false },
            status:
              q.view === 'friends'
                ? 'accepted'
                : q.view === 'requests'
                  ? 'pending'
                  : { $in: ['removed', 'rejected'] },
          }),
    };
  if(q.view==='requests'&&q.direction)filter.requestedBy=q.direction==='incoming'?{$ne:req.user._id}:req.user._id;
  const rows = await Friend.find(filter)
    .sort({ updatedAt: -1, _id: 1 })
    .skip((q.page - 1) * 30)
    .limit(30)
    .lean();
  const [users, counts, total] = await Promise.all([
      User.find({ _id: { $in: rows.map((f) => peer(f, req.user._id)) }, active: true })
        .select('name username avatar')
        .lean(),
      Message.aggregate([
        {
          $match: {
            friendship: { $in: rows.map((f) => f._id) },
            recipient: req.user._id,
            readAt: null,
          },
        },
        { $group: { _id: '$friendship', total: { $sum: 1 } } },
      ]),
      Friend.countDocuments(filter),
    ]),
    byUser = new Map(users.map((u) => [String(u._id), dto(u)])),
    byCount = new Map(counts.map((c) => [String(c._id), c.total]));
  const data = rows.map((f) => ({
    id: f._id,
    revision: f.revision,
    status: f.status,
    incoming: !same(f.requestedBy, req.user._id),
    blocked: f.blockedBy.some((id) => same(id, req.user._id)),
    user: byUser.get(String(peer(f, req.user._id))) || {
      id: peer(f, req.user._id),
      name: 'Cuenta no disponible',
    },
    unread: byCount.get(String(f._id)) || 0,
  }));
  respond(res, { data, page: q.page, hasMore: total > q.page * 30 });
};
exports.request = async (req, res) => {
  await limit(req, 'requests', 20, 3600000);
  const { userId } = v.parse(v.z.strictObject({ userId: v.id }), req.body),
    target = oid(userId);
  if (same(target, req.user._id))
    throw new HttpError(400, 'SELF_REQUEST', 'No puedes agregarte a ti mismo.');
  if (
    !(await User.exists({
      _id: target,
      active: true,
      invitationPending: { $ne: true },
      username: { $type: 'string' },
    }))
  )
    throw new HttpError(404, 'NOT_FOUND', 'Usuario no disponible');
  const [a, b] = [String(req.user._id), String(target)].sort();
  let f;
  try {
    f = await Friend.findOneAndUpdate(
      { a, b },
      { $setOnInsert: { a, b, requestedBy: req.user._id, lastRequestAt: new Date() } },
      { upsert: true, returnDocument: 'after' },
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
    f = await Friend.findOne({ a, b });
  }
  if (f.blockedBy.length) throw new HttpError(404, 'NOT_FOUND', 'Usuario no disponible');
  if (['removed', 'rejected'].includes(f.status)) {
    if (Date.now() - f.updatedAt.getTime() < 86400000)
      throw new HttpError(429, 'REQUEST_COOLDOWN', 'Espera un día antes de enviar otra solicitud.');
    f = await Friend.findOneAndUpdate(
      { _id: f._id, revision: f.revision, 'blockedBy.0': { $exists: false } },
      {
        $set: {
          status: 'pending',
          requestedBy: req.user._id,
          lastRequestAt: new Date(),
          requestReadAt: null,
        },
        $inc: { revision: 1 },
      },
      { returnDocument: 'after' },
    );
    if (!f) throw new HttpError(409, 'STALE_VERSION', 'La solicitud cambió. Actualiza la lista.');
  }
  respond(res, { data: { id: f._id, status: f.status } });
};
exports.act = async (req, res) => {
  await limit(req, 'actions', 40);
  const { action, revision } = v.parse(
      v.z.strictObject({
        action: v.z.enum(['accept', 'reject', 'cancel', 'remove', 'block', 'unblock']),
        revision: v.z.number().int().positive(),
      }),
      req.body,
    ),
    f = await owned(req),
    mine = f.blockedBy.some((id) => same(id, req.user._id));
  let update;
  if (action === 'block')
    update = { $addToSet: { blockedBy: req.user._id }, $set: { status: 'removed' } };
  else if (action === 'unblock' && mine)
    update = { $pull: { blockedBy: req.user._id }, $set: { status: 'removed' } };
  else if (
    !f.blockedBy.length &&
    ['accept', 'reject'].includes(action) &&
    f.status === 'pending' &&
    !same(f.requestedBy, req.user._id)
  )
    update = { $set: { status: action === 'accept' ? 'accepted' : 'rejected' } };
  else if (
    !f.blockedBy.length &&
    ((action === 'cancel' && f.status === 'pending' && same(f.requestedBy, req.user._id)) ||
      (action === 'remove' && f.status === 'accepted'))
  )
    update = { $set: { status: 'removed' } };
  if (!update)
    throw new HttpError(
      409,
      'INVALID_ACTION',
      'Esta acción ya no está disponible. Actualiza la lista.',
    );
  const changed = await Friend.findOneAndUpdate(
    { _id: f._id, revision },
    { ...update, $inc: { revision: 1 } },
    { returnDocument: 'after' },
  );
  if (!changed)
    throw new HttpError(409, 'STALE_VERSION', 'La relación cambió. Actualiza la lista.');
  respond(res, { ok: true });
};
exports.messages = async (req, res) => {
  const f = await owned(req),
    q = v.parse(
      v.z
        .strictObject({
          before: v.z.coerce.number().int().positive().optional(),
          after: v.z.coerce.number().int().nonnegative().optional(),
        })
        .refine((q) => q.before === undefined || q.after === undefined),
      req.query,
    ),
    incremental = q.after !== undefined;
  const [rows, u, refresh] = await Promise.all([
    Message.find({
      friendship: f._id,
      ...(q.before
        ? { sequence: { $lt: q.before } }
        : incremental
          ? { sequence: { $gt: q.after } }
          : {}),
    })
      .sort({ sequence: incremental ? 1 : -1 })
      .limit(50)
      .lean(),
    User.findOne({ _id: peer(f, req.user._id), active: true })
      .select('name username avatar')
      .lean(),
    incremental
      ? Message.find({
          friendship: f._id,
          sequence: { $lte: q.after },
          resource: { $exists: true },
        })
          .select('resource sequence')
          .sort({ sequence: -1 })
          .limit(50)
          .lean()
      : [],
  ]);
  if (!incremental) rows.reverse();
  // Resolve each unique resource once per request; never cache its public visibility across requests.
  const references = [...rows, ...refresh].map((m) => m.resource).filter(Boolean),
    churchIds = [
      ...new Set(references.filter((r) => r.type === 'church').map((r) => String(r.id))),
    ],
    eventIds = [...new Set(references.filter((r) => r.type === 'event').map((r) => String(r.id)))];
  const [churches, events] = await Promise.all([
    churchIds.length
      ? Church.find({ _id: { $in: churchIds }, ...require('../services/church.service').visible })
          .select('identification.name media')
          .lean()
      : [],
    eventIds.length
      ? Event.aggregate([
          { $match: { _id: { $in: eventIds.map((id) => new Types.ObjectId(id)) } } },
          ...require('../services/event.service').publicStages(),
          { $project: { title: 1, cover: 1 } },
        ])
      : [],
  ]);
  const resources = new Map();
  for (const c of churches) {
    const images = (c.media || []).filter(
        (m) => m.type === 'image' && /^https?:\/\//i.test(m.url || ''),
      ),
      image = images.find((m) => m.category === 'banner') || images[0];
    resources.set('church:' + c._id, {
      type: 'church',
      id: c._id,
      title: c.identification.name,
      path: '/iglesia/' + c._id,
      ...(image ? { image: { url: image.url, focalX: image.focalX, focalY: image.focalY } } : {}),
    });
  }
  for (const e of events)
    resources.set('event:' + e._id, {
      type: 'event',
      id: e._id,
      title: e.title,
      path: '/evento/' + e._id,
      ...(e.cover?.url && /^https?:\/\//i.test(e.cover.url)
        ? { image: { url: e.cover.url, focalX: e.cover.focalX, focalY: e.cover.focalY } }
        : {}),
    });
  const presentation = (m) => {
    const shared = m.resource ? resources.get(m.resource.type + ':' + m.resource.id) || null : null;
    return {
      id: m._id,
      sequence: m.sequence,
      resource: shared,
      resourceUnavailable: !!m.resource && !shared,
    };
  };
  const data = await Promise.all(
      rows.map(async (m) => ({
        ...(await presentation(m)),
        mine: same(m.sender, req.user._id),
        text: m.text,
        at: m.createdAt,
      })),
    ),
    resourceUpdates = await Promise.all(refresh.map(presentation));
  respond(res, {
    data,
    ...(incremental ? { resourceUpdates } : {}),
    user: u ? dto(u) : { name: 'Cuenta no disponible' },
    canSend: f.status === 'accepted' && !f.blockedBy.length && !!u,
    nextBefore: !incremental && rows.length === 50 ? rows[0].sequence : null,
  });
};
exports.send = async (req, res) => {
  await limit(req, 'messages', 30);
  const data = v.parse(
      v.z
        .strictObject({
          clientId: v.z.string().uuid(),
          text: v.z.string().trim().max(2000).default(''),
          resource: v.z.strictObject({ type: v.z.enum(['church', 'event']), id: v.id }).optional(),
        })
        .refine((d) => d.text.length || d.resource, 'Escribe un mensaje o comparte una ficha.'),
      req.body,
    ),
    f = await owned(req),
    other = peer(f, req.user._id);
  if (
    f.status !== 'accepted' ||
    f.blockedBy.length ||
    !(await User.exists({ _id: other, active: true }))
  )
    throw new HttpError(
      403,
      'FRIENDSHIP_REQUIRED',
      'Solo puedes escribir a amigos que hayan aceptado tu solicitud.',
    );
  const existing = await Message.findOne({ sender: req.user._id, clientId: data.clientId }).lean();
  if (existing) {
    if (
      !same(existing.friendship, f._id) ||
      existing.text !== data.text ||
      JSON.stringify(
        existing.resource
          ? { type: existing.resource.type, id: String(existing.resource.id) }
          : null,
      ) !== JSON.stringify(data.resource || null)
    )
      throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'Identificador de envío ya utilizado.');
    return respond(res, { ok: true });
  }
  if (data.resource && !(await resource(data.resource)))
    throw new HttpError(404, 'NOT_FOUND', 'La publicación no está disponible para compartir.');
  const gate = await Friend.findOneAndUpdate(
    { _id: f._id, revision: f.revision, status: 'accepted', 'blockedBy.0': { $exists: false } },
    { $inc: { sequence: 1 } },
    { returnDocument: 'after' },
  );
  if (!gate)
    throw new HttpError(409, 'FRIENDSHIP_CHANGED', 'La amistad cambió; actualiza la conversación.');
  let message;
  try {
    message = await Message.create({
      ...data,
      friendship: f._id,
      sender: req.user._id,
      recipient: other,
      sequence: gate.sequence,
    });
  } catch (e) {
    if (e.code !== 11000) throw e;
    const previous = await Message.findOne({ sender: req.user._id, clientId: data.clientId });
    if (
      !previous ||
      !same(previous.friendship, f._id) ||
      previous.text !== data.text ||
      JSON.stringify(
        previous.resource
          ? { type: previous.resource.type, id: String(previous.resource.id) }
          : null,
      ) !== JSON.stringify(data.resource || null)
    )
      throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'Identificador de envío ya utilizado.');
    return respond(res, { ok: true });
  }
  if (
    !(await Friend.exists({
      _id: f._id,
      revision: f.revision,
      status: 'accepted',
      'blockedBy.0': { $exists: false },
    }))
  ) {
    await Message.deleteOne({ _id: message._id });
    throw new HttpError(409, 'FRIENDSHIP_CHANGED', 'La amistad cambió; el mensaje no se conservó.');
  }
  const recipient = await User.findById(other).select('username email').lean();
  if (recipient?.username === 'koinonia_admin' || recipient?.email === 'koinoniapp@gmail.com') {
    await require('../services/admin-notification.service').send(
      req,
      'Nuevo mensaje en Koinonía de ' + (req.user.name || req.user.username || 'un usuario'),
      ['Recibiste un mensaje nuevo en el sistema de mensajes.',
        'De: ' + (req.user.name || 'Usuario') + (req.user.username ? ' (@' + req.user.username + ')' : ''),
        'Correo de la cuenta: ' + (req.user.email || 'no disponible'),
        'Fecha: ' + new Date(message.createdAt || Date.now()).toLocaleString('es-CL', { timeZone: 'America/Santiago' })],
      '/#/amigos',
    );
  }
  respond(res, { ok: true });
};
exports.read = async (req, res) => {
  const { sequence } = v.parse(
      v.z.strictObject({ sequence: v.z.number().int().nonnegative() }),
      req.body,
    ),
    f = await owned(req);
  if (sequence > f.sequence) throw new HttpError(400, 'INVALID_READ', 'Lectura inválida');
  await Message.updateMany(
    { friendship: f._id, recipient: req.user._id, sequence: { $lte: sequence }, readAt: null },
    { $set: { readAt: new Date() } },
    { timestamps: false },
  );
  respond(res, { ok: true });
};
exports.summary = async (req, res) => {
  const [requests, rows] = await Promise.all([
    Friend.countDocuments({
      ...member(req.user._id),
      status: 'pending',
      requestedBy: { $ne: req.user._id },
      'blockedBy.0': { $exists: false },
    }),
    Message.aggregate([
      { $match: { recipient: req.user._id, readAt: null } },
      {
        $lookup: {
          from: Friend.collection.name,
          localField: 'friendship',
          foreignField: '_id',
          as: 'friend',
        },
      },
      { $unwind: '$friend' },
      { $match: { 'friend.status': 'accepted', 'friend.blockedBy.0': { $exists: false } } },
      { $count: 'total' },
    ]),
  ]);
  respond(res, { data: { requests, unread: rows[0]?.total || 0 } });
};

exports.notificationStages = (user) => [
  {
    $match: {
      ...member(user._id),
      requestedBy: { $ne: user._id },
      status: 'pending',
      'blockedBy.0': { $exists: false },
    },
  },
  {
    $lookup: {
      from: User.collection.name,
      localField: 'requestedBy',
      foreignField: '_id',
      as: 'sender',
    },
  },
  { $unwind: '$sender' },
  { $match: { 'sender.active': true } },
  {
    $project: {
      _id: 1,
      source: { $literal: 'friendship' },
      churchName: { $ifNull: ['$sender.name', '$sender.username'] },
      text: { $literal: 'Te envió una solicitud de amistad.' },
      at: '$lastRequestAt',
      read: { $ne: [{ $ifNull: ['$requestReadAt', null] }, null] },
    },
  },
];
exports.readNotification = async (req, res) => {
  const f = await Friend.findOne({
    _id: oid(req.params.id),
    ...member(req.user._id),
    requestedBy: { $ne: req.user._id },
    status: 'pending',
    'blockedBy.0': { $exists: false },
  });
  if (!f) return false;
  await Friend.updateOne(
    { _id: f._id, revision: f.revision },
    { $set: { requestReadAt: new Date() } },
    { timestamps: false },
  );
  respond(res, { ok: true });
  return true;
};
