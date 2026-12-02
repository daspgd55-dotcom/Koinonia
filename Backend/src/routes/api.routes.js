const follow = require('../controllers/church-follow.controller');
const router = require('express').Router();
const { auth, roles } = require('../middleware/auth.middleware');
const authController = require('../controllers/auth.controller');
const user = require('../controllers/user.controller'),
  church = require('../controllers/church.controller');
const interaction = require('../controllers/interaction.controller'),
  source = require('../controllers/source.controller');
router.get('/users/me/home', auth, require('../controllers/home.controller').get);
router.get('/churches/:id/followers/count', follow.count);
router.get('/churches/:id/follow', auth, follow.get);
router.put('/churches/:id/follow', auth, follow.set);
const social = require('../controllers/social.controller');
router.get('/usernames/availability', social.availability);
router.get('/friends/search', auth, social.search);
router.get('/friends/summary', auth, social.summary);
router.get('/friends', auth, social.list);
router.post('/friends', auth, social.request);
router.patch('/friends/:id', auth, social.act);
router.get('/friends/:id/messages', auth, social.messages);
router.post('/friends/:id/messages', auth, social.send);
router.post('/friends/:id/read', auth, social.read);
const managers = roles('representative', 'admin'),
  admin = roles('admin');
const makeIntegration = require('../controllers/make-outreach.controller');
for (const op of ['claim', 'check', 'result'])
  router.post('/integrations/make/outreach/' + op, makeIntegration.auth, makeIntegration[op]);
router.post(
  '/integrations/make/outreach/members/claim',
  makeIntegration.auth,
  makeIntegration.claimMembers,
);
const makeQueue = require('../controllers/church-make-queue.controller');
const makeMemberQueue = require('../controllers/church-make-member-queue.controller');
router.post('/church-make-messages/sync', auth, admin, makeQueue.sync);
router.post(
  '/church-outreach-invitations/:id/make-failed-members',
  auth,
  admin,
  makeMemberQueue.queueFailedMembers,
);
router.get(
  '/church-make-messages/final-attempt-candidates',
  auth,
  admin,
  makeQueue.finalAttemptCandidates,
);
router.post('/church-make-messages/final-attempts', auth, admin, makeQueue.createFinalAttempts);
router.get('/church-make-messages/preparable', auth, admin, makeQueue.preparable);
router.post('/church-make-messages/:id/trash', auth, admin, makeQueue.trash);
router.get('/church-make-messages', auth, admin, makeQueue.list);
router.post('/church-make-messages/:id/prepare', auth, admin, makeQueue.prepare);
router.post('/church-outreach-access/renew', makeQueue.renew);
const campaign = require('../controllers/church-campaign.controller');
router.post('/church-campaigns/preview', auth, admin, campaign.preview);
router.post('/church-campaigns/prepare', auth, admin, campaign.prepare);
const outreach = require('../controllers/church-outreach.controller');
const contactImport = require('../controllers/church-contact-import.controller');
router.post('/church-contact-imports/preview', auth, admin, contactImport.preview);
router.post('/church-contact-imports/resolve', auth, admin, contactImport.resolve);
router.post('/church-contact-imports/confirm', auth, admin, contactImport.confirm);
router.get('/church-contact-imports', auth, admin, contactImport.list);
const outreachAdmin = require('../controllers/church-outreach-admin.controller');
const outreachMember = require('../controllers/church-outreach-member.controller');
const outreachMail = require('../controllers/church-outreach-mail.controller');
router.post(
  '/church-outreach-invitations/:id/send-members',
  auth,
  admin,
  makeMemberQueue.blockResendAfterFailure,
  outreachMail.sendMembers,
);
router.get('/church-outreach-mail-batches', auth, admin, outreachMail.list);
router.post('/church-outreach-mail-batches/preview', auth, admin, outreachMail.preview);
router.post('/church-outreach-mail-batches', auth, admin, outreachMail.prepare);
router.get('/church-outreach-mail-batches/:id', auth, admin, outreachMail.detail);
router.post('/church-outreach-mail-batches/:id/simulate', auth, admin, outreachMail.simulate);
router.post('/church-outreach-mail-batches/:id/enqueue', auth, admin, outreachMail.enqueue);
router.post('/church-outreach-mail-batches/:id/cancel', auth, admin, outreachMail.cancel);
router.post('/church-outreach-invitations/:id/member-link', auth, admin, outreachMember.issue);
router.post('/church-outreach-invitations/:id/member-revoke', auth, admin, outreachMember.revoke);
router.post('/church-outreach-members/inspect', auth, outreachMember.limit, outreachMember.inspect);
router.post('/church-outreach-members/respond', auth, outreachMember.limit, outreachMember.respond);
router.get('/church-outreach-invitations/inbox', auth, admin, outreachAdmin.inbox);
router.get('/church-outreach-invitations/churches', auth, admin, outreachAdmin.churches);
router.get('/church-outreach-invitations/related', auth, admin, outreachAdmin.related);
router.post('/church-outreach-invitations/:id/review', auth, admin, outreachAdmin.review);
const outreachAccess = require('../controllers/church-outreach-access.controller');
router.post('/church-outreach-access/begin', outreachAccess.limit, outreachAccess.begin);
router.post('/church-outreach-access/response', outreachAccess.limit, outreachAccess.respond);
router.post('/church-outreach-invitations/:id/link', auth, admin, outreachAccess.issue);
router.get('/church-outreach-invitations', auth, admin, outreach.list);
router.post('/church-outreach-invitations', auth, admin, outreach.create);
router.get('/church-outreach-invitations/:id', auth, admin, outreachAdmin.detail);
router.get('/church-outreach-invitations/:id/events', auth, admin, outreach.events);
router.post('/church-outreach-invitations/:id/trash', auth, admin, outreachAdmin.trash);
router.post('/church-outreach-invitations/:id/actions', auth, admin, outreach.action);
const registrations = require('../controllers/church-registration.controller');
router.use('/church-registrations', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  await require('../services/account-security.service').quota(
    req.app.locals.config,
    'registration-requests',
    req.ip,
    90,
    900000,
  );
  next();
});
router.post('/church-registrations', registrations.create);
router.post('/church-registrations/confirm', registrations.confirm);
router.post('/church-registrations/recover', registrations.recover);
router.get('/church-registrations/track', registrations.track);
router.get('/church-registrations/lookup', registrations.lookup);
router.post('/church-registrations/respond', registrations.respond);
router.post('/church-registrations/invitation', registrations.invitation);
router.post('/church-registrations/decline', registrations.decline);
router.post('/church-registrations/accept', auth, registrations.accept);
router.get('/church-registrations', auth, admin, registrations.list);
router.get('/church-registrations/candidates', auth, admin, registrations.candidates);
router.get('/church-registrations/target/:id', auth, admin, registrations.target);
router.get('/church-registrations/:id', auth, admin, registrations.detail);
router.patch('/church-registrations/:id', auth, admin, registrations.review);
router.post('/church-registrations/:id/queue-authority', auth, admin, registrations.queueAuthority);
router.post('/church-registrations/:id/approve', auth, admin, registrations.approve);
router.post('/church-registrations/:id/invite', auth, admin, registrations.invite);
router.post('/church-registrations/:id/revoke', auth, admin, registrations.revoke);
router.post('/church-registrations/:id/notify', auth, admin, registrations.notify);
router.post('/church-registrations/:id/privacy', auth, admin, registrations.privacy);
const maintenance = require('../controllers/maintenance.controller');
router.get('/security/maintenance', auth, admin, maintenance.history);
router.post('/security/maintenance/simulate', auth, admin, maintenance.simulate);
const invitations = require('../controllers/security-invitations.controller');
router.get('/security/invitations', auth, admin, invitations.list);
router.post('/security/invitations/:id', auth, admin, invitations.act);
const securityMail = require('../controllers/security-mail.controller');
router.get('/security/mail', auth, admin, securityMail.list);
router.post('/security/mail/:id/retry', auth, admin, securityMail.retry);
const collaboration = require('../controllers/event-collaboration.controller');
router.get('/event-collaborations', auth, managers, collaboration.inbox);
router.get('/events/:id/collaborations', auth, managers, collaboration.list);
router.post('/events/:id/collaborations', auth, managers, collaboration.invite);
router.patch('/events/:id/collaborations/:churchId', auth, managers, collaboration.act);
const events = require('../controllers/event.controller');
const participation = require('../controllers/event-participation.controller');
router.get('/events/mine', auth, participation.mine);
router.get('/events/:id/participation', auth, participation.get);
router.put('/events/:id/participation', auth, participation.set);
router.get('/events/:id/interest-count', participation.interestCount);
router.get('/events/:id/participation-counts', auth, managers, participation.counts);
router.get('/events/manage', auth, managers, events.manage);
router.get('/events/manage/:id', auth, managers, events.detail);
router.get(
  '/events',
  (req, res, next) => (req.headers.authorization ? auth(req, res, next) : next()),
  events.list,
);
router.post('/events/:id/view', auth, require('../controllers/event-view.controller').record);
router.post('/events', auth, managers, events.create);
router.get('/events/:id', events.get);
router.patch('/events/:id', auth, managers, events.update);
router.patch('/events/:id/publication', auth, managers, events.publication);
router.patch('/events/:id/status', auth, managers, events.state);
const linkedCommunity = require('../controllers/linked-community.controller');
router.get('/communities/manage', auth, managers, linkedCommunity.manage);
router.get('/communities/manage/:id', auth, managers, linkedCommunity.detail);
router.get('/communities', linkedCommunity.list);
router.post('/communities', auth, managers, linkedCommunity.create);
router.get('/communities/:id', linkedCommunity.get);
router.patch('/communities/:id', auth, managers, linkedCommunity.update);
router.delete('/communities/:id', auth, managers, linkedCommunity.remove);
router.post('/communities/:id/move', auth, managers, linkedCommunity.move);
router.patch('/communities/:id/status', auth, managers, linkedCommunity.status);
const media = require('../controllers/media.controller');
const eventCover = require('../controllers/event-cover.controller');
router.post(
  '/events/:id/cover',
  auth,
  managers,
  media.limit,
  eventCover.authorize,
  require('express').raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  eventCover.upload,
);
const communityMedia = require('../controllers/linked-community-media.controller');
router.post(
  '/communities/:id/media',
  auth,
  managers,
  media.limit,
  communityMedia.authorize,
  require('express').raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  communityMedia.upload,
);
router.post(
  '/churches/:id/media',
  auth,
  managers,
  media.limit,
  media.authorize,
  require('express').raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  media.upload,
);
router.delete('/churches/:id/media/:index', auth, managers, media.authorize, media.remove);

const experiences = require('../controllers/experience.controller');
const experienceLimit = require('express-rate-limit').rateLimit({
  windowMs: 3600000,
  limit: 5,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMIT', message: 'Has enviado varias experiencias. Inténtalo más tarde.' },
  },
});
router.get('/churches/:id/experiences', experiences.list);
router.get('/churches/:id/experiences/mine', auth, experiences.mine);
router.post('/churches/:id/experiences', auth, experienceLimit, experiences.create);
router.get('/experiences/manage', auth, managers, experiences.manage);
router.patch('/experiences/:id', auth, experienceLimit, experiences.edit);
router.post('/experiences/:id/withdraw', auth, experiences.withdraw);
router.post('/experiences/:id/reports', auth, experienceLimit, experiences.report);
router.patch('/experiences/:id/moderation', auth, managers, experiences.moderate);
const visits = require('../controllers/visit.controller');
const visitLimit = require('express-rate-limit').rateLimit({
  windowMs: 3600000,
  limit: 15,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMIT', message: 'Has enviado varios avisos. Inténtalo más tarde.' },
  },
});
router.get('/churches/:id/visit-options', visits.options);
router.post('/churches/:id/visits', auth, visitLimit, visits.create);
router.get('/visits/mine', auth, visits.mine);
router.get('/visits/churches', auth, managers, visits.churches);
router.get('/visits/manage', auth, managers, visits.manage);
router.patch('/visits/:id/reschedule', auth, visitLimit, visits.reschedule);
router.patch('/visits/:id', auth, visits.update);
router.patch('/visits/:id/manage', auth, managers, visits.staffUpdate);
router.get('/notifications', auth, visits.notifications);
router.patch('/notifications/:id/read', auth, visits.readNotification);
const verification = require('../controllers/email-verification.controller');
router.use('/auth', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.post('/auth/resend-verification', verification.resend);
router.post('/auth/verify-email', verification.verify);
router.post('/auth/accept-invitation', verification.accept);
router.get('/auth/capabilities', (req, res) =>
  res.json({
    emailVerificationRequired: !req.app.locals.config.verificationPaused,
    representativePasswordAllowed: !!req.app.locals.config.verificationPaused,
  }),
);
router.post('/auth/register', authController.register);
const browserSession=require('../services/browser-session');
router.post('/auth/refresh',browserSession.guard,browserSession.refresh);
router.post('/auth/logout',browserSession.guard,browserSession.logout);
router.post('/auth/login', authController.login);
const mfa = require('../controllers/mfa.controller');
router.post('/auth/mfa/login', mfa.login);
router.get('/auth/mfa', auth, admin, mfa.status);
router.post('/auth/mfa/setup', auth, admin, mfa.setup);
router.post('/auth/mfa/confirm', auth, admin, mfa.confirm);
router.post('/auth/mfa/manage', auth, admin, mfa.manage);

const passwords = require('../controllers/password.controller');
router.post('/auth/forgot-password', passwords.forgot);
router.post('/auth/reset-password', passwords.reset);
router.post('/auth/change-password', auth, passwords.change);
router.put('/users/me/membership', auth, user.membership);
const avatar = require('../controllers/avatar.controller');
router.put(
  '/users/me/avatar',
  auth,
  media.limit,
  avatar.authorize,
  require('express').raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  avatar.upload,
);
router.delete('/users/me/avatar', auth, avatar.authorize, avatar.remove);
const addressLimit = require('express-rate-limit').rateLimit({
  windowMs: 3600000,
  limit: 20,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMIT',
      message: 'Has consultado varias direcciones. Inténtalo más tarde.',
    },
  },
});
router.post(
  '/users/me/address/resolve',
  auth,
  addressLimit,
  require('../controllers/address-location.controller').resolve,
);
router.get('/users/me', auth, user.profile);
router.patch('/users/me', auth, user.updateProfile);
router.put('/users/me/preferences', auth, user.preferences);
router.get('/users/manage', auth, admin, user.listManaged);
router.patch('/users/manage/:id', auth, admin, user.updateManaged);
router.get('/users/lookup', auth, admin, user.lookup);
router.post('/users/:id/promote-representative', auth, admin, user.promoteRepresentative);
router.patch('/users/:id/role', auth, admin, user.role);
router.post('/representatives', auth, admin, church.createRepresentative);
router.get('/representatives', auth, admin, church.eligibleRepresentatives);
router.get('/churches/management-permissions', auth, managers, church.managementPermissions);
router.post('/churches/:id/representative-welcome', auth, managers, church.welcome);
router.get('/churches/manage', auth, managers, church.mine);
router.get('/churches/manage/:id/checklist', auth, managers, church.checklist);
router.get('/churches/manage/:id', auth, managers, church.detail);
const team = require('../controllers/church-team.controller');
router.get('/churches/:id/team', auth, managers, team.list);
router.get('/churches/:id/team/lookup', auth, managers, team.lookup);
router.put('/churches/:id/team', auth, managers, team.assign);
router.post('/churches/:id/meeting-identifiers', auth, managers, church.meetingIdentifiers);
router.post('/churches/:id/leader-identifiers', auth, managers, church.leaderIdentifiers);
router.get('/churches/search', church.list);
router.get('/churches/nearby', church.list);
router.get('/churches', church.list);
router.post('/churches', auth, admin, church.create);
router.get('/churches/:id/sources', source.list);
router.post('/churches/:id/sources', auth, managers, source.create);
router.post('/churches/:id/publication-request', auth, managers, church.requestPublication);
router.patch('/churches/:id/status', auth, managers, church.status);
router.put('/churches/:id/representatives', auth, admin, church.representatives);
router.get('/churches/:id', church.get);
router.put('/churches/:id', auth, managers, church.update);
router.delete('/churches/:id', auth, admin, church.remove);
router.post('/churches/:id/restore', auth, admin, church.restore);
router.get('/sources/pending', auth, admin, source.pending);
router.patch('/sources/:sourceId/status', auth, admin, source.status);
router.post('/interactions', auth, interaction.set);
router.get('/users/me/interactions', auth, interaction.list);
router.delete('/interactions/:churchId', auth, interaction.remove);
router.get('/recommendations/capabilities', (req, res) =>
  res.json({ traditional: true, semantic: false, semanticStatus: 'not_implemented' }),
);
router.post(
  '/recommendations',
  auth,
  require('../controllers/recommendation.controller').recommend,
);

module.exports = router;
