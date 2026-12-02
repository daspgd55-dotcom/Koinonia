const { z, id, parse } = require('../validation/schemas'),
  { expectedVersion } = require('../utils/resource-version'),
  { quota, hash } = require('../services/account-security.service'),
  svc = require('../services/church-outreach-member.service');
const token = z.string().regex(/^[a-f0-9]{64}$/),
  email = z.string().trim().toLowerCase().email().max(254),
  reply = (res, data) =>
    res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'no-referrer').json(data);
exports.issue = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const body = parse(z.strictObject({ email }), req.body),
    invitation = parse(id, req.params.id),
    config = req.app.locals.config;
  await quota(config, 'outreach-member-issue-admin', String(req.user._id), 30, 3600000);
  await quota(config, 'outreach-member-issue-contact', body.email, 5, 86400000);
  reply(res, await svc.issue(invitation, body.email, expectedVersion(req), req.user));
};
exports.revoke = async (req, res) => {
  const body = parse(
    z.strictObject({ email, reason: z.string().trim().max(2000).default('') }),
    req.body,
  );
  reply(
    res,
    await svc.revoke(
      parse(id, req.params.id),
      body.email,
      expectedVersion(req),
      body.reason,
      req.user,
    ),
  );
};
exports.limit = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  await quota(req.app.locals.config, 'outreach-member-ip', req.ip, 40, 900000);
  await quota(req.app.locals.config, 'outreach-member-user', String(req.user._id), 30, 900000);
  next();
};
exports.inspect = async (req, res) => {
  const body = parse(z.strictObject({ token }), req.body);
  reply(res, await svc.inspect(body.token, req.user, req.app.locals.config));
};
exports.respond = async (req, res) => {
  const body = parse(z.strictObject({ token, answer: z.enum(['accept', 'decline']) }), req.body);
  await quota(req.app.locals.config, 'outreach-member-token', hash(body.token), 15, 900000);
  const { directNotice, adminNotice, ...result } = await svc.respond(
    body.token,
    body.answer,
    req.user,
    req.app.locals.config,
  );
  if (adminNotice) await require('../services/admin-notification.service').send(
    req, adminNotice.subject, adminNotice.lines, adminNotice.path,
  );
  if (directNotice) {
    try {
      await require('../services/account-security.service').send(
        req,
        directNotice.email,
        directNotice.subject,
        directNotice.text,
        directNotice.html,
      );
      result.confirmationMail = 'accepted';
    } catch {
      result.confirmationMail = 'unconfirmed';
    }
  }
  reply(res, result);
};
