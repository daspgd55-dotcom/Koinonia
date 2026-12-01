const queue = require('./mail-queue.service'),
  Visit = require('../models/visit.model'),
  mail = require('./account-security.service');
const content = (cfg, c) => ({
  subject: 'Nuevo aviso de visita en Koinonía',
  text:
    'Hay un nuevo aviso de visita para ' +
    c.identification.name +
    '. Coordina la recepción con los representantes autorizados. Los detalles personales solo están disponibles para usuarios autorizados en ' +
    cfg.mail.appUrl +
    '/#/administracion/visitas',
});
async function prepare(req, c) {
  const cfg = req.app.locals.config,
    settings = c.visitSettings;
  if (!cfg.mail) return { mailStatus: 'unavailable' };
  const emails = await recipients(c);
  if (!emails.length) return { mailStatus: 'disabled' };
  if (!queue.enabled(cfg)) return { mailStatus: 'pending_direct' };
  queue.validate(cfg);
  const { subject, text } = content(cfg, c);
  return {
    mailStatus: 'queued',
    mailOutbox: emails.map((email) => queue.entry(cfg, email, subject, text)),
  };
}
async function deliver(req, c, item) {
  if (item.mailStatus !== 'pending_direct') return;
  const cfg = req.app.locals.config,
    { subject, text } = content(cfg, c);
  let failed = false;
  await Promise.all(
    (await recipients(c)).map(async (email) => {
      try {
        await mail.send(req, email, subject, text);
      } catch {
        failed = true;
      }
    }),
  );
  await Visit.updateOne(
    { _id: item._id },
    { $set: { mailStatus: failed ? 'unconfirmed' : 'accepted' } },
  );
}
async function recipients(c) {
  const settings = c.visitSettings || {},
    emails = settings.emailEnabled ? [...(settings.emailRecipients || [])] : [];
  if (settings.welcomeEmailEnabled !== false) {
    const users = await require('../models/user.model')
      .find({
        _id: { $in: c.representatives || [] },
        active: true,
        role: 'representative',
        invitationPending: { $ne: true },
      })
      .select('_id email role')
      .lean();
    for (const u of users)
      if (
        require('./church-permissions').subrole(c, u) === 'welcome' &&
        (settings.accessMode !== 'selected' ||
          (settings.representativeIds || []).some((id) => String(id) === String(u._id)))
      )
        emails.push(u.email);
  }
  return [...new Set(emails.filter(Boolean).map((email) => email.trim().toLowerCase()))];
}
module.exports = { prepare, deliver };
