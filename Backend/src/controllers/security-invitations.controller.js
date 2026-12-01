const User = require('../models/user.model'),
  Church = require('../models/church.model'),
  s = require('../services/account-security.service'),
  v = require('../validation/schemas'),
  { HttpError } = require('../utils/errors');
exports.list = async (req, res) => {
  const page = v.parse(v.z.coerce.number().int().min(1).max(10000).default(1), req.query.page),
    filter = { invitationPending: true };
  const [rows, total] = await Promise.all([
    User.find(filter)
      .select('_id name role active +invitationRevokedAt +emailAction.expiresAt +invitationAudit')
      .sort({ _id: 1 })
      .skip((page - 1) * 20)
      .limit(20)
      .lean(),
    User.countDocuments(filter),
  ]);
  const data = await Promise.all(
    rows.map(async (u) => ({
      id: u._id,
      name: u.name,
      role: u.role,
      active: u.active,
      status: u.invitationRevokedAt
        ? 'revoked'
        : u.emailAction?.expiresAt > new Date()
          ? 'pending'
          : 'expired',
      expiresAt: u.emailAction?.expiresAt || null,
      assignments: await Church.countDocuments({ representatives: u._id }),
      audit: (u.invitationAudit || []).map((x) => ({ action: x.action, at: x.at, actor: x.actor })),
    })),
  );
  res.set('Cache-Control', 'no-store').json({ data, total, page });
};
exports.act = async (req, res) => {
  const id = v.parse(v.id, req.params.id),
    { action } = v.parse(v.z.strictObject({ action: v.z.enum(['resend', 'revoke']) }), req.body),
    cfg = req.app.locals.config;
  await s.quota(cfg, 'invitation-maintenance', req.user.id, 10, 3600000);
  const user = await User.findOne({
    _id: id,
    role: 'representative',
    invitationPending: true,
    invitationRevokedAt: { $exists: false },
  });
  if (!user)
    throw new HttpError(409, 'INVITATION_UNAVAILABLE', 'La invitación ya no está disponible.');
  if (action === 'resend') {
    if (!user.active)
      throw new HttpError(409, 'INVITATION_INACTIVE', 'Revisa primero el estado de la cuenta.');
    await s.quota(cfg, 'mail-email', user.email, 5, 3600000);
    const sent = await s.issue(req, user, 'invite');
    return res.json({
      message:
        sent === 'queued'
          ? 'Invitación en cola.'
          : sent
            ? 'Invitación aceptada para envío.'
            : 'No se emitió otro enlace. Espera el cooldown o revisa el transporte.',
    });
  }
  const result = await User.updateOne(
    {
      _id: id,
      role: 'representative',
      invitationPending: true,
      invitationRevokedAt: { $exists: false },
    },
    {
      $set: { invitationRevokedAt: new Date() },
      $unset: { 'emailAction.hash': 1 },
      $inc: { sessionVersion: 1 },
      $push: {
        invitationAudit: {
          $each: [{ actor: req.user._id, at: new Date(), action: 'revoked' }],
          $slice: -50,
        },
      },
    },
  );
  if (!result.modifiedCount)
    throw new HttpError(409, 'INVITATION_CHANGED', 'La invitación cambió. Actualiza la lista.');
  res.json({
    message:
      'Invitación revocada. La cuenta y sus asignaciones se conservan; no puede activarse con ese enlace.',
  });
};
