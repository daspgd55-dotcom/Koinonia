const Job = require('../models/mail-job.model'),
  Mail = require('../models/church-outreach-mail.model'),
  MailEvent = require('../models/mail-event.model'),
  Contact = require('../models/church-outreach-contact.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  { hash } = require('./account-security.service');
async function sync(jobId) {
  let job = await Job.findById(jobId);
  if (!job) {
    const saved = await Mail.findOne({ jobId });
    if (saved?.providerId)
      job = {
        outreachMail: saved._id,
        providerId: saved.providerId,
        source: saved.source,
        state: saved.state === 'queued' ? 'pending' : 'accepted',
        attempts: saved.attempts,
        acceptedAt: saved.acceptedAt,
      };
  }
  if (!job?.outreachMail) return;
  await Mail.db.transaction(async (session) => {
    const mail = await Mail.findById(job.outreachMail).session(session);
    if (!mail) return;
    const events = job.providerId
        ? await MailEvent.find({
            providerId: job.providerId,
            source: job.source === 'simulated' ? 'simulated' : 'provider',
          })
            .session(session)
            .lean()
        : [],
      has = (type) => events.some((e) => e.type === type);
    let state = has('email.complained')
      ? 'complained'
      : has('email.bounced')
        ? 'bounced'
        : has('email.failed')
          ? 'failed'
          : has('email.delivered')
            ? 'delivered'
            : job.state === 'accepted' || events.length
              ? 'accepted'
              : job.state === 'failed'
                ? 'failed'
                : job.state === 'obsolete'
                  ? 'cancelled'
                  : 'queued';
    const rank = {
      queued: 0,
      cancelled: 1,
      accepted: 2,
      delivered: 3,
      failed: 4,
      bounced: 5,
      complained: 6,
    };
    if (rank[mail.state] > rank[state]) state = mail.state;
    mail.state = state;
    mail.attempts = Math.max(mail.attempts || 0, job.attempts || 0);
    mail.providerId = job.providerId;
    mail.source = events.length && job.source !== 'simulated' ? 'provider' : job.source;
    if (job.acceptedAt) mail.acceptedAt = job.acceptedAt;
    else if (events.length)
      mail.acceptedAt =
        mail.acceptedAt ||
        events.reduce((d, e) => (e.occurredAt < d ? e.occurredAt : d), events[0].occurredAt);
    if (has('email.delivered'))
      mail.deliveredAt = events.find((e) => e.type === 'email.delivered').occurredAt;
    if (['bounced', 'complained', 'failed', 'cancelled'].includes(state))
      mail.stoppedAt = mail.stoppedAt || new Date();
    await mail.save({ session });
    if (job.source !== 'simulated' && ['bounced', 'complained'].includes(state))
      await Contact.updateOne(
        { _id: hash(String(mail.church) + '\n' + mail.email) },
        {
          $setOnInsert: { church: mail.church, email: mail.email },
          $set: {
            deliveryBlocked: true,
            deliveryBlockReason: state,
            deliveryBlockedAt: new Date(),
          },
        },
        { upsert: true, session },
      );
    if (mail.kind === 'institutional')
      await Invitation.updateOne(
        { _id: mail.invitation, lastMail: mail._id },
        {
          $set: {
            'delivery.state': state === 'complained' ? 'bounced' : state,
            'delivery.updatedAt': new Date(),
            'delivery.providerId': job.providerId,
            'delivery.attempts': mail.attempts,
          },
        },
        { session, runValidators: true },
      );
  });
}
module.exports = { sync };
