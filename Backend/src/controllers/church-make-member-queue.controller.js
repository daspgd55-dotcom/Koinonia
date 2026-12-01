const { randomBytes, randomUUID } = require('node:crypto'),
  { id, parse } = require('../validation/schemas'),
  Message = require('../models/church-make-message.model'),
  Member = require('../models/church-outreach-member.model'),
  Mail = require('../models/church-outreach-mail.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  Church = require('../models/church.model'),
  templates = require('../services/church-outreach-mail-templates'),
  outreach = require('../services/church-outreach-mail.service'),
  queue = require('../services/mail-queue.service'),
  { hash } = require('../services/account-security.service'),
  { HttpError } = require('../utils/errors');
exports.blockResendAfterFailure = async (req, res, next) => {
  const invitation = parse(id, req.params.id),
    failed = await Mail.exists({ invitation, kind: 'member', state: 'failed' }),
    queued = await Message.exists({
      invitation,
      kind: 'member',
      state: { $in: ['pending', 'prepared', 'reserved', 'uncertain', 'accepted'] },
      trashedAt: null,
    });
  if (failed || queued)
    throw new HttpError(
      409,
      'RESEND_STOPPED_USE_MAKE',
      'Resend quedó detenido para este ciclo. Revisa los fallidos y usa la cola Make para evitar duplicados.',
    );
  next();
};
exports.queueFailedMembers = async (req, res) => {
  const invitation = parse(id, req.params.id),
    cfg = req.app.locals.config;
  if (!cfg.mail || !cfg.mailQueue || !cfg.makeOutreach?.enabled)
    throw new HttpError(
      409,
      'MAKE_QUEUE_NOT_CONFIGURED',
      'Configura la integración Make, el correo y el cifrado de cola antes de usar esta alternativa.',
    );
  const row = await Invitation.findById(invitation);
  if (!row || !row.active || row.expiresAt <= new Date() || row.noContact?.requested)
    throw new HttpError(409, 'CYCLE_NOT_ACTIVE', 'El ciclo ya no está vigente.');
  const latest = await Mail.aggregate([
    { $match: { invitation: row._id, kind: 'member' } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$member', mail: { $first: '$$ROOT' } } },
    { $match: { 'mail.state': 'failed' } },
  ]);
  let added = 0,
    skipped = [];
  for (const item of latest) {
    const failed = item.mail,
      member = await Member.findOne({
        _id: failed.member,
        invitation: row._id,
        active: true,
        state: { $in: ['prepared', 'pending'] },
      }).select('+tokenHash');
    if (!member) {
      skipped.push(failed.email);
      continue;
    }
    if (
      (await outreach.suppressed(member.church, member.email)) ||
      (await outreach.suppressed(member.church, row.recipient.email))
    ) {
      skipped.push(failed.email);
      continue;
    }
    const key =
        'member:' +
        String(member._id) +
        ':' +
        String(member.approvedAt?.getTime() || member.version),
      prior = await Message.findOne({ key });
    if (prior && !['failed', 'cancelled'].includes(prior.state)) {
      skipped.push(failed.email);
      continue;
    }
    const church = await Church.findById(member.church);
    if (!church || church.mergedInto) {
      skipped.push(failed.email);
      continue;
    }
    const token = randomBytes(32).toString('hex'),
      expiresAt = new Date(Math.min(Date.now() + 7 * 86400000, row.expiresAt.getTime()));
    member.tokenHash = hash(token);
    member.issuedAt = new Date();
    member.expiresAt = expiresAt;
    member.state = 'pending';
    member.version++;
    await member.save();
    const content = templates.render({
        kind: 'member',
        church,
        role: member.subrole,
        link: cfg.mail.appUrl + '/#/invitacion-equipo?token=' + token,
      }),
      payloadId = randomUUID(),
      entry = queue.entry(
        cfg,
        member.email,
        content.subject,
        content.text,
        { outreachMakeMember: String(member._id) },
        content.html,
      );
    await Message.findOneAndUpdate(
      { key },
      {
        $set: {
          invitation: row._id,
          member: member._id,
          memberTokenHash: member.tokenHash,
          kind: 'member',
          state: 'prepared',
          payload: entry.payload,
          payloadId: entry.id,
          templateVersion: templates.version,
          expiresAt: entry.expiresAt,
          reason: 'Reemplazo por fallo registrado de Resend',
        },
        $unset: {
          reservationHash: 1,
          reservedUntil: 1,
          checkedAt: 1,
          providerId: 1,
          resultAt: 1,
          trashedAt: 1,
          trashedBy: 1,
        },
        $setOnInsert: { key },
      },
      { upsert: true, new: true, runValidators: true },
    );
    added++;
  }
  res.set('Cache-Control', 'no-store').json({
    added,
    skipped,
    notice: added
      ? 'No continúes enviando estas invitaciones por Resend. Make recogerá los mensajes preparados.'
      : 'No hay fallidos elegibles para pasar a Make.',
  });
};
