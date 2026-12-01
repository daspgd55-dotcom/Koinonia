const Church = require('../models/church.model'),
  User = require('../models/user.model'),
  svc = require('../services/church.service'),
  p = require('../services/church-permissions'),
  v = require('../validation/schemas'),
  { HttpError } = require('../utils/errors');
const get = (req, session = null) => svc.managed(req, { permission: 'team', session });
async function view(c) {
  const users = await User.find({ role:{$ne:'admin'}, _id: { $in: c.representatives } })
    .select('_id name username email role active')
    .lean();
  return {
    version: c.metadata.version,
    data: users.map((u) => ({
      ...u,
      subrole:
        c.representativeRoles?.find((r) => String(r.user) === String(u._id))?.subrole ||
        'administrator',
    })),
  };
}
exports.list = async (req, res) =>
  res.set('Cache-Control', 'no-store').json(await view(await get(req)));
exports.lookup = async (req, res) => {
  await get(req);
  const query = v
      .parse(v.z.strictObject({ identifier: v.z.string().trim().min(3).max(254) }), req.query)
      .identifier.toLowerCase(),
    u = await User.findOne({
      role:{$ne:'admin'}, active: true,
      ...(query.includes('@') ? { email: query } : { username: query.replace(/^@/, '') }),
    })
      .select('_id name username email role')
      .lean();
  res.set('Cache-Control', 'no-store').json({ data: u || null });
};
exports.assign = async (req, res) => {
  const updated = await Church.db.transaction(async (session) => {
    const c = await get(req, session);
    svc.checkVersion(req, c);
    const { userId, subrole } = v.parse(
        v.z.strictObject({
          userId: v.id,
          subrole: v.z.enum(['administrator', 'moderator', 'editor', 'welcome', 'remove']),
        }),
        req.body,
      ),
      u = await User.findOne({ _id: userId, ...(subrole === 'remove' ? {} : { active: true }) })
        .select('_id role')
        .session(session);
    if (!u) throw new HttpError(404, 'NOT_FOUND', 'Usuario activo no encontrado');
    const current = c.representatives.some((id) => String(id) === userId)
      ? c.representativeRoles.find((r) => String(r.user) === userId)?.subrole || 'administrator'
      : null;
    if (
      req.user.role !== 'admin' &&
      (subrole === 'administrator' || current === 'administrator' || u.role === 'admin')
    )
      throw new HttpError(
        403,
        'ADMIN_REQUIRED',
        'Solo un administrador global puede asignar o modificar representantes administradores.',
      );
    const ids = c.representatives.map(String).filter((id) => id !== userId),
      entries = c.representativeRoles
        .filter((r) => String(r.user) !== userId)
        .map((r) => ({ user: r.user, subrole: r.subrole }));
    if (subrole !== 'remove') {
      ids.push(userId);
      entries.push({ user: userId, subrole });
    }
    if (ids.length > 20)
      throw new HttpError(400, 'TEAM_LIMIT', 'Máximo 20 representantes por iglesia');
    if (
      !ids.some(
        (id) =>
          (entries.find((r) => String(r.user) === id)?.subrole || 'administrator') ===
          'administrator',
      )
    )
      throw new HttpError(
        409,
        'LAST_ADMIN',
        'Debe quedar al menos un representante administrador.',
      );
    const updated = await Church.findOneAndUpdate(
      { _id: c._id, 'metadata.version': c.metadata.version, __v: c.__v },
      {
        $set: {
          representatives: ids,
          representativeRoles: entries,
          updatedBy: req.user._id,
          'visitSettings.representativeIds': (c.visitSettings?.representativeIds || []).filter(
            (id) => ids.includes(String(id)),
          ),
        },
        $inc: { 'metadata.version': 1, __v: 1 },
        $push: {
          teamAudit: {
            $each: [
              {
                actor: req.user._id,
                at: new Date(),
                user: userId,
                subrole,
                action: subrole === 'remove' ? 'remove' : 'assign',
              },
            ],
            $slice: -200,
          },
        },
      },
      { returnDocument: 'after', runValidators: true, session },
    );
    if (!updated)
      throw new HttpError(409, 'STALE_VERSION', 'El equipo cambió. Recarga antes de guardar.');
    if (subrole !== 'remove' && u.role === 'user')
      await User.updateOne(
        { _id: u._id, role: 'user' },
        { $set: { role: 'representative' }, $inc: { sessionVersion: 1 } },
        { session },
      );
    return updated;
  });
  res.set('Cache-Control', 'no-store').json(await view(updated));
};
