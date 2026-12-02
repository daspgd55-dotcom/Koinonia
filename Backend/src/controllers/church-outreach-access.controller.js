const { z, id, parse } = require('../validation/schemas'),
  { expectedVersion } = require('../utils/resource-version'),
  { quota, hash } = require('../services/account-security.service'),
  svc = require('../services/church-outreach-access.service');
const reply = (res, data) =>
  res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'no-referrer').json(data);
exports.limit = async (req, res, next) => {
  res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'no-referrer');
  await quota(req.app.locals.config, 'outreach-access-ip', req.ip, 40, 900000);
  next();
};
exports.issue = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const invitation = parse(id, req.params.id);
  parse(z.strictObject({}), req.body);
  const cfg = req.app.locals.config;
  await quota(cfg, 'outreach-issue-admin', String(req.user._id), 30, 3600000);
  await quota(cfg, 'outreach-issue-invitation', invitation, 5, 86400000);
  const row = await require('../models/church-outreach-invitation.model')
    .findById(invitation)
    .select('contactKey');
  if (row) await quota(cfg, 'outreach-issue-contact', row.contactKey, 5, 86400000);
  const result = await svc.issue(invitation, expectedVersion(req), req.user);
  res.set('ETag', '"' + result.version + '"');
  reply(res, result);
};
exports.begin = async (req, res) => {
  const { token } = parse(z.strictObject({ token: z.string().max(256) }), req.body);
  await quota(req.app.locals.config, 'outreach-link-attempt', hash(token), 10, 900000);
  reply(res, await svc.begin(token));
};
exports.respond = async (req, res) => {
  const { answer, submission } = parse(require('../validation/church-outreach-response'), req.body),
    token = req.get('X-Outreach-Session') || '';
  await quota(
    req.app.locals.config,
    'outreach-session-attempt',
    hash(token.slice(0, 256)),
    20,
    900000,
  );
  const { adminNotice, ...result } = await svc.respond(token, answer, submission);
  if (adminNotice) await require('../services/admin-notification.service').send(
    req, adminNotice.subject, adminNotice.lines, adminNotice.path,
  );
  reply(res, result);
};
