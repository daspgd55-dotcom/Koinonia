const { randomBytes } = require('node:crypto'),
  Member = require('../models/church-outreach-member.model'),
  Lock = require('../models/church-outreach-team-lock.model'),
  Invitation = require('../models/church-outreach-invitation.model'),
  Church = require('../models/church.model'),
  User = require('../models/user.model'),
  Event = require('../models/church-outreach-event.model'),
  base = require('./church-outreach.service'),
  security = require('./account-security.service'),
  { HttpError } = require('../utils/errors');
const fail = (message, code = 'MEMBER_CONFLICT') => new HttpError(409, code, message),
  unavailable = () =>
    new HttpError(
      400,
      'MEMBER_UNAVAILABLE',
      'Invitación no disponible para esta cuenta. Comprueba el correo, la vigencia o solicita revisión.',
    );
async function lock(church, session) {
  await Lock.findOneAndUpdate(
    { _id: church },
    { $inc: { version: 1 } },
    { upsert: true, session, returnDocument: 'after' },
  );
}
const currentRole = (c, id) =>
  c.representatives.some((v) => String(v) === String(id))
    ? c.representativeRoles.find((r) => String(r.user) === String(id))?.subrole || 'administrator'
    : null;
async function validAdmins(c, config, session) {
  const ids = c.representatives.filter((id) => currentRole(c, id) === 'administrator'),
    users = await User.find({
      _id: { $in: ids },
      active: true,
      role: { $in: ['representative', 'admin'] },
      invitationPending: { $ne: true },
    }).session(session);
  return users.filter((u) => !security.required(u, config));
}
async function audit(row, member, action, actor, session) {
  await Event.create(
    [
      {
        invitation: row._id,
        actor: actor._id,
        actorType:
          actor.role === 'admin' && action !== 'member_accepted' && action !== 'member_declined'
            ? 'admin'
            : 'member',
        action,
        memberEmail: member.email,
        reason: member.reason,
        invitationVersion: row.version,
        churchVersion: row.targetReview?.churchVersion,
      },
    ],
    { session },
  );
}
async function cancel(row, session) {
  if (row.review?.state !== 'clarification')
    for (const p of row.proposedRepresentatives || []) {
      if (p.acceptanceState === 'pending') {
        p.acceptanceState = 'revoked';
        p.activationState = 'not_started';
      }
    }
  await Member.updateMany(
    { invitation: row._id, state: { $in: ['prepared', 'pending'] } },
    { $set: { state: 'revoked', active: false, revokedAt: new Date() }, $inc: { version: 1 } },
    { session },
  );
}
// Called in the same transaction as review. No accounts, tokens or mail are created here.
async function prepare(row, decisions, actor, config, session) {
  await lock(row.church, session);
  const c = await Church.findById(row.church).session(session);
  if (!c || c.mergedInto) throw fail('La iglesia requiere revisión administrativa.');
  const now = new Date();
  await Member.updateMany(
    { church: c._id, active: true, expiresAt: { $lte: now } },
    { $set: { state: 'expired', active: false }, $inc: { version: 1 } },
    { session },
  );
  for (const d of decisions) {
    const p = row.proposedRepresentatives.find((p) => p.email === d.email),
      existing = await Member.findOne({ invitation: row._id, email: d.email }).session(session);
    if (d.state === 'rejected') {
      if (existing && existing.state !== 'accepted') {
        existing.state = 'revoked';
        existing.active = false;
        existing.revokedAt = now;
        existing.version++;
        await existing.save({ session });
      }
      p.acceptanceState = 'revoked';
      p.activationState = 'not_started';
      continue;
    }
    const other = await Member.findOne({
      church: c._id,
      email: d.email,
      active: true,
      invitation: { $ne: row._id },
    }).session(session);
    if (other)
      throw fail('Ya hay una invitación individual vigente para ' + d.email + ' en otro ciclo.');
    const u = await User.findOne({ email: d.email }).session(session),
      role = u ? currentRole(c, u._id) : null,
      subrole = role && !d.changeExistingRole ? role : d.subrole;
    if (
      existing &&
      ['prepared', 'pending'].includes(existing.state) &&
      existing.subrole === subrole &&
      existing.changeExistingRole === !!d.changeExistingRole &&
      existing.expectedSubrole === (role || undefined)
    ) {
      p.acceptanceState = 'pending';
      p.approvedSubrole = subrole;
      continue;
    }
    const member = existing || new Member({ invitation: row._id, church: c._id, email: d.email });
    if (member.state === 'accepted')
      throw fail('Para modificar un acceso ya aceptado utiliza el equipo.');
    Object.assign(member, {
      subrole,
      changeExistingRole: !!d.changeExistingRole,
      expectedSubrole: role || undefined,
      expectedUser: role ? u._id : undefined,
      state: 'prepared',
      active: true,
      expiresAt: row.expiresAt,
      approvedBy: actor._id,
      approvedAt: now,
      reason: row.review.reason,
      tokenHash: undefined,
      issuedAt: undefined,
      revokedAt: undefined,
    });
    member.version++;
    await member.save({ session });
    p.acceptanceState = 'pending';
    p.activationState = 'pending';
    p.approvedSubrole = subrole;
  }
  const pending = await Member.find({
      church: c._id,
      active: true,
      expiresAt: { $gt: now },
    }).session(session),
    users = await User.find({ _id: { $in: c.representatives } })
      .select('email')
      .session(session),
    emails = new Set(users.map((u) => u.email));
  if (
    c.representatives.length +
      new Set(pending.filter((m) => !emails.has(m.email)).map((m) => m.email)).size >
    20
  )
    throw fail('El equipo y las invitaciones pendientes superarían 20 representantes.');
  const admins = await validAdmins(c, config, session),
    projected = admins.filter(
      (u) =>
        !pending.some(
          (m) => m.email === u.email && m.changeExistingRole && m.subrole !== 'administrator',
        ),
    );
  if (
    decisions.some((d) => d.state === 'approved') &&
    pending.length &&
    !projected.length &&
    !pending.some((m) => m.subrole === 'administrator')
  )
    throw fail(
      'Aprueba primero al menos una persona administradora válida para el equipo resultante.',
      'ADMIN_REQUIRED',
    );
}
async function usable(member, row, session) {
  if (
    !member ||
    !row ||
    !['prepared', 'pending'].includes(member.state) ||
    !member.active ||
    member.expiresAt <= new Date() ||
    !row.active ||
    row.expiresAt <= new Date() ||
    row.noContact?.requested
  )
    throw unavailable();
  const contact = await base.lockContact(row, session);
  if (contact.noContact) throw unavailable();
  const p = row.proposedRepresentatives.find((p) => p.email === member.email);
  if (p?.reviewState !== 'approved') throw unavailable();
  return p;
}
async function issue(id, email, version, actor) {
  if (actor?.role !== 'admin')
    throw new HttpError(403, 'FORBIDDEN', 'Se requiere administración global');
  return Invitation.db.transaction(async (session) => {
    const row = await Invitation.findById(id).session(session);
    if (!row || row.version !== version)
      throw fail('La invitación cambió. Actualiza el contexto.', 'STALE_VERSION');
    await lock(row.church, session);
    const member = await Member.findOne({ invitation: id, email })
      .select('+tokenHash')
      .session(session);
    await usable(member, row, session);
    const target = await base.inspectTarget(row.church, session);
    if (!base.readiness(row, target, await base.lockContact(row, session)).preparationReady)
      throw fail('Revisa el destino antes de emitir un enlace individual.');
    if (member.issuedAt && Date.now() - member.issuedAt.getTime() < 60000)
      throw new HttpError(429, 'RATE_LIMIT', 'Espera un minuto antes de renovar el enlace.');
    const token = randomBytes(32).toString('hex');
    member.tokenHash = security.hash(token);
    member.issuedAt = new Date();
    member.expiresAt = new Date(Math.min(Date.now() + 7 * 86400000, row.expiresAt.getTime()));
    member.state = 'pending';
    member.version++;
    await member.save({ session });
    row.version++;
    await row.save({ session });
    await audit(row, member, 'member_link_issued', actor, session);
    return {
      path: '/#/invitacion-equipo?token=' + token,
      expiresAt: member.expiresAt,
      version: row.version,
      delivery: 'not_sent',
    };
  });
}
async function revoke(id, email, version, reason, actor) {
  if (actor?.role !== 'admin')
    throw new HttpError(403, 'FORBIDDEN', 'Se requiere administración global');
  return Invitation.db.transaction(async (session) => {
    const row = await Invitation.findById(id).session(session);
    if (!row || row.version !== version) throw fail('La invitación cambió.', 'STALE_VERSION');
    await lock(row.church, session);
    const m = await Member.findOne({ invitation: id, email }).session(session);
    if (!m || m.state === 'accepted')
      throw fail('Una asignación aceptada se gestiona desde el equipo.');
    m.state = 'revoked';
    m.active = false;
    m.revokedAt = new Date();
    m.reason = reason;
    m.version++;
    await m.save({ session });
    const p = row.proposedRepresentatives.find((p) => p.email === email);
    if (p) {
      p.acceptanceState = 'revoked';
      p.activationState = 'not_started';
    }
    row.version++;
    await row.save({ session });
    await audit(row, m, 'member_revoked', actor, session);
    return { version: row.version };
  });
}
async function resolve(token, user, session) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) throw unavailable();
  const m = await Member.findOne({
    tokenHash: security.hash(token),
    purpose: 'church_team_acceptance',
    email: user.email,
  }).session(session);
  if (!m) throw unavailable();
  const row = await Invitation.findById(m.invitation).session(session);
  return { m, row };
}
async function inspect(token, user, config) {
  const { m, row } = await resolve(token, user, null);
  if (m.state === 'accepted' && String(m.acceptedBy) === String(user._id))
    return { accepted: true, churchId: m.church, subrole: m.acceptedSubrole };
  if (
    !row ||
    !row.active ||
    row.noContact?.requested ||
    !m.active ||
    m.state !== 'pending' ||
    m.expiresAt <= new Date() ||
    row.expiresAt <= new Date()
  )
    throw unavailable();
  const c = await Church.findById(m.church).select(
    'identification.name representatives representativeRoles mergedInto',
  );
  if (!c || c.mergedInto) throw unavailable();
  const target = await base.inspectTarget(m.church),
    contact = await require('../models/church-outreach-contact.model').findById(row.contactKey);
  if (!base.readiness(row, target, contact).preparationReady)
    throw fail('La ficha o el equipo cambiaron. Pide que se revise el destino de la invitación.');
  return {
    church: { id: c._id, name: c.identification.name },
    email: m.email,
    subrole: m.subrole,
    expiresAt: m.expiresAt,
    requiresAdministratorFirst:
      m.subrole !== 'administrator' && !(await validAdmins(c, config, null)).length,
  };
}
async function respond(token, answer, user, config) {
  return Invitation.db.transaction(async (session) => {
    const { m, row } = await resolve(token, user, session);
    await lock(m.church, session);
    // A replay acknowledges the committed decision, never restores permissions removed later.
    if (m.state === 'accepted' && answer === 'accept' && String(m.acceptedBy) === String(user._id))
      return { accepted: true, churchId: m.church, reauthRequired: false, replayed: true };
    if (m.state === 'declined' && answer === 'decline') return { accepted: false, replayed: true };
    const p = await usable(m, row, session);
    if (m.state !== 'pending') throw unavailable();
    const u = await User.findById(user._id).select('+sessionVersion').session(session);
    if (
      !u?.active ||
      u.email !== m.email ||
      u.invitationPending ||
      security.required(u, config) ||
      (u.sessionVersion || 0) !== (user.sessionVersion || 0)
    )
      throw unavailable();
    if (answer === 'decline') {
      m.state = 'declined';
      m.active = false;
      m.declinedAt = new Date();
      p.acceptanceState = 'declined';
      p.activationState = 'not_started';
      m.version++;
      row.version++;
      await m.save({ session });
      await row.save({ session });
      await audit(row, m, 'member_declined', u, session);
      return { accepted: false };
    }
    const c = await Church.findById(m.church).session(session),
      target = await base.inspectTarget(m.church, session);
    if (
      !c ||
      c.mergedInto ||
      !base.readiness(row, target, await base.lockContact(row, session)).preparationReady
    )
      throw fail('La ficha o el equipo cambiaron. Solicita una nueva revisión administrativa.');
    const prior = currentRole(c, u._id);
    if (m.expectedUser && String(m.expectedUser) !== String(u._id))
      throw fail('La cuenta destinataria cambió; solicita revisión.');
    if (prior !== (m.expectedSubrole || null))
      throw fail('Tu asignación previa cambió; solicita revisión.');
    const assigned = prior && !m.changeExistingRole ? prior : m.subrole;
    if (!prior && c.representatives.length >= 20) throw fail('El equipo alcanzó 20 personas.');
    const admins = await validAdmins(c, config, session);
    if (assigned !== 'administrator' && !admins.some((a) => String(a._id) !== String(u._id)))
      throw fail(
        'Primero debe aceptar una persona administradora. Puedes volver a intentarlo después.',
        'FIRST_ADMIN_REQUIRED',
      );
    if (!prior) c.representatives.push(u._id);
    c.representativeRoles = c.representativeRoles.filter((r) => String(r.user) !== String(u._id));
    c.representativeRoles.push({ user: u._id, subrole: assigned });
    c.metadata.version++;
    c.updatedBy = m.approvedBy;
    c.teamAudit.push({
      actor: m.approvedBy,
      at: new Date(),
      user: u._id,
      subrole: assigned,
      action: 'outreach_accept',
    });
    c.teamAudit = c.teamAudit.slice(-200);
    await c.save({ session });
    const queue = require('./mail-queue.service'),
      outreachMail = require('./church-outreach-mail.service');
    const canNotify =
      config.mail &&
      config.outreachMail?.enabled &&
      !(await outreachMail.suppressed(c._id, m.email, session)) &&
      !(await outreachMail.suppressed(c._id, row.recipient.email, session));
    const notice = canNotify
      ? {
          email: m.email,
          ...require('./church-outreach-mail-templates').render({
            stage: 'activated',
            church: c,
            role: assigned,
            link: config.mail.appUrl + '/#/login?iglesia=' + c._id,
          }),
        }
      : null;
    const queued = !!notice && queue.enabled(config);
    const reauthRequired = true;
    const changed = await User.updateOne(
      {
        _id: u._id,
        email: m.email,
        active: true,
        $or: [
          { sessionVersion: u.sessionVersion || 0 },
          ...(!u.sessionVersion ? [{ sessionVersion: { $exists: false } }] : []),
        ],
      },
      {
        $set: { role: u.role === 'user' ? 'representative' : u.role },
        $inc: { sessionVersion: 1 },
        ...(queued
          ? {
              $push: {
                mailOutbox: queue.entry(
                  config,
                  notice.email,
                  notice.subject,
                  notice.text,
                  { outreachConfirmation: String(m._id) },
                  notice.html,
                ),
              },
            }
          : {}),
      },
      { session },
    );
    if (!changed.matchedCount) throw unavailable();
    m.state = 'accepted';
    m.active = false;
    m.acceptedBy = u._id;
    m.acceptedAt = new Date();
    m.acceptedSubrole = assigned;
    m.version++;
    p.user = u._id;
    p.acceptanceState = 'accepted';
    p.activationState = 'active';
    // Advance only the fingerprint for the exact team change just authorized, not publication/verification.
    const updated = await base.inspectTarget(c._id, session);
    row.targetReview.fingerprint = updated.fingerprint;
    row.targetReview.churchVersion = updated.churchVersion;
    row.targetReview.teamSize = updated.teamSize;
    row.version++;
    await m.save({ session });
    await row.save({ session });
    await audit(row, m, 'member_accepted', u, session);
    return {
      accepted: true,
      churchId: c._id,
      reauthRequired,
      subrole: assigned,
      adminNotice: {
        subject: 'Representante activó su acceso · ' + c.identification.name,
        lines: ['Una persona aceptó la invitación y ya forma parte del equipo de la iglesia.',
          'Iglesia: ' + c.identification.name, 'Nombre: ' + (u.name || 'Sin nombre'),
          'Correo: ' + u.email, 'Función asignada: ' + assigned],
        path: '/#/administracion/invitaciones',
      },
      confirmationMail: queued ? 'queued' : notice ? 'pending' : 'not_sent',
      ...(notice && !queued ? { directNotice: notice } : {}),
    };
  });
}
module.exports = { prepare, cancel, issue, revoke, inspect, respond };
