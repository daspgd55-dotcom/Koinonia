const Request = require('../models/church-registration.model'),
  Church = require('../models/church.model'),
  User = require('../models/user.model'),
  Access = require('../models/church-registration-access.model'),
  Event = require('../models/church-registration-event.model'),
  s = require('../services/account-security.service'),
  svc = require('../services/church-registration.service'),
  { z, parse, id } = require('../validation/schemas'),
  { HttpError } = require('../utils/errors');
const text = (max) => z.string().trim().min(1).max(max),
  email = z.string().trim().toLowerCase().email().max(254),
  url = z
    .string()
    .url()
    .max(500)
    .refine((x) => /^https?:\/\//i.test(x)),
  version = z.number().int().nonnegative(),
  rawToken = z.string().regex(/^[a-f0-9]{64}$/),
  subrole = z.enum(['administrator', 'editor', 'moderator', 'welcome']);
const meaningful = (max, min, label) =>
  z
    .string()
    .trim()
    .min(min, `${label}: escribe al menos ${min} caracteres.`)
    .max(max)
    .refine((v) => {
      const letters = v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z]/g, '');
      return (
        letters.length >= 2 &&
        new Set(letters).size >= 2 &&
        !/^(test|prueba|asdf|qwerty|xxx|na|no aplica)$/i.test(v.trim())
      );
    }, `${label}: indica información descriptiva, no letras repetidas ni texto de relleno.`);
const authority = z
  .strictObject({
    name: meaningful(100, 3, 'Nombre de la autoridad').optional(),
    role: meaningful(100, 3, 'Cargo de la autoridad').optional(),
    email: z.union([email, z.literal('')]).default(''),
    phone: z
      .string()
      .trim()
      .max(30)
      .default('')
      .refine(
        (v) =>
          !v ||
          (/^[+\d\s().-]+$/.test(v) &&
            v.replace(/\D/g, '').length >= 8 &&
            v.replace(/\D/g, '').length <= 15 &&
            new Set(v.replace(/\D/g, '')).size >= 3),
        'Indica un teléfono válido con código de país o de área.',
      ),
    authorized: z.literal(true),
  })
  .refine((v) => !!(v.email || v.phone), 'Indica al menos un correo o teléfono de la autoridad.');
const input = z.strictObject({
  church: z.strictObject({
    name: meaningful(200, 3, 'Nombre de la iglesia'),
    address: meaningful(300, 5, 'Dirección'),
    commune: meaningful(100, 3, 'Comuna'),
    city: meaningful(100, 3, 'Ciudad'),
    authorityContact: authority,
    website: z.union([url, z.literal('')]).default(''),
    socialLinks: z.array(url).max(6).default([]),
  }),
  applicant: z.strictObject({
    name: meaningful(100, 3, 'Tu nombre'),
    email,
    relationship: meaningful(200, 3, 'Vínculo con la iglesia'),
  }),
  representatives: z
    .array(z.strictObject({ email, proposedSubrole: subrole }))
    .max(19)
    .default([]),
  comments: z.string().trim().max(3000).default(''),
  suggestedChurchId: id.optional(),
  authorized: z.literal(true),
  communications: z.literal(true),
});
const reply = (res, data) => res.set('Cache-Control', 'no-store').json(data),
  check = (row, v) => {
    if (!row) throw new HttpError(404, 'NOT_FOUND', 'Solicitud no encontrada.');
    if (row.version !== v)
      throw svc.fail('La solicitud cambió. Recarga antes de guardar.', 'STALE_VERSION');
  },
  requestId = (req) => parse(id, req.params.id),
  sessionToken = (req) => req.get('X-Registration-Session');
async function save(row, session) {
  row.version++;
  await row.save({ session });
}
const escapeSearch = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function searchPattern(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map(
      (word) =>
        new RegExp(
          escapeSearch(word).replace(
            /[aeioun]/gi,
            (c) =>
              ({ a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]', o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]' })[
                c.toLowerCase()
              ],
          ),
          'i',
        ),
    );
}
exports.lookup = async (req, res) => {
  const d = parse(
    z.strictObject({
      q: z.string().trim().min(3).max(120),
      commune: z.string().trim().max(100).optional(),
    }),
    req.query,
  );
  await s.quota(req.app.locals.config, 'registration-lookup', req.ip, 60, 900000);
  const filter = {
    mergedInto: null,
    $and: searchPattern(d.q).map((pattern) => ({ 'identification.name': pattern })),
  };
  if (d.commune) filter['location.commune'] = new RegExp('^' + escapeSearch(d.commune) + '$', 'i');
  const found = await Church.find(filter)
    .select('_id identification.name location.address location.commune location.city')
    .sort({ 'identification.name': 1, _id: 1 })
    .limit(11)
    .lean();
  reply(res, {
    data: found.slice(0, 10).map((c) => ({
      _id: c._id,
      name: c.identification?.name,
      address: c.location?.address || '',
      commune: c.location?.commune || '',
      city: c.location?.city || '',
    })),
    hasMore: found.length > 10,
  });
};
exports.create = async (req, res) => {
  const data = parse(input, req.body),
    cfg = req.app.locals.config;
  s.mailReady(cfg);
  await s.quota(cfg, 'registration-ip', req.ip, 5, 3600000);
  await s.quota(cfg, 'registration-email', data.applicant.email, 3, 3600000);
  if (new Set(data.representatives.map((p) => p.email)).size !== data.representatives.length)
    throw new HttpError(
      400,
      'DUPLICATE_EMAIL',
      'Cada representante debe aparecer una sola vez en el equipo. Puedes usar el mismo correo de la persona solicitante.',
    );
  const result = await Request.db.transaction(async (session) => {
    const now = new Date();
    if (
      data.suggestedChurchId &&
      !(await Church.exists({ _id: data.suggestedChurchId, mergedInto: null }).session(session))
    )
      throw svc.fail(
        'La ficha sugerida cambió o fue unificada. Busca nuevamente para seleccionarla.',
      );
    const [row] = await Request.create(
      [
        {
          church: data.church,
          applicant: data.applicant,
          representatives: data.representatives,
          comments: data.comments,
          reference: require('node:crypto').randomUUID(),
          source: 'public_registration_v2',
          status: 'pending_review',
          identityReview: { suggestedChurchId: data.suggestedChurchId },
          consents: [
            'representation_authorization',
            'registration_communications',
            'authority_contact_permission',
          ].map((purpose) => ({ purpose, textVersion: '3', acceptedAt: now })),
          provenance: [
            ...Object.keys(data.church).map((k) => 'church.' + k),
            ...Object.keys(data.applicant).map((k) => 'applicant.' + k),
            ...data.representatives.flatMap((_, i) => [
              'representatives.' + i + '.email',
              'representatives.' + i + '.proposedSubrole',
            ]),
            'comments',
          ].map((field) => ({ field, source: 'applicant_declaration', at: now })),
          retention: {
            policy: 'review_after_180_days_no_automatic_deletion',
            reviewAt: new Date(Date.now() + 180 * 86400000),
          },
        },
      ],
      { session },
    );
    await svc.event(row, 'received', session, { to: 'pending_review' });
    const access = await svc.ticket(row, 'session', row.applicant.email, session);
    await row.save({ session });
    const adminNotice = await svc.prepareAdminNotice(req, row, session);
    return { row, access, adminNotice };
  });
  await svc.deliverAdminNotice(req, result.adminNotice, result.row._id);
  res.status(201);
  reply(res, {
    data: svc.publicView(result.row),
    session: result.access.raw,
    message: 'Solicitud recibida. El equipo revisará los antecedentes de la iglesia.',
  });
};
exports.confirm = async (req, res) => {
  const { token: raw } = parse(z.strictObject({ token: rawToken }), req.body);
  await s.quota(req.app.locals.config, 'registration-confirm', req.ip, 30, 3600000);
  const result = await Request.db.transaction(async (session) => {
    let pair;
    try {
      pair = await svc.authorize(raw, 'confirm', session);
    } catch (e) {
      if (e.code !== 'INVALID_LINK') throw e;
      const legacy = await Request.findOneAndUpdate(
        {
          status: 'pending_email',
          'confirmation.hash': s.hash(raw),
          'confirmation.expiresAt': { $gt: new Date() },
        },
        { $unset: { 'confirmation.hash': 1 } },
        { returnDocument: 'after', session },
      );
      if (legacy) {
        const replacement = await svc.ticket(legacy, 'confirm', legacy.applicant.email, session);
        pair = { row: legacy, token: replacement.entry };
      } else pair = await svc.authorize(raw, 'access', session);
    }
    const { row, token } = pair;
    if (row.noContact) throw svc.fail('Se ha detenido el contacto de esta solicitud.');
    if (!(await Access.findOneAndDelete({ _id: token._id }).session(session)))
      throw svc.fail('El enlace ya se utilizó.');
    if (token.kind === 'confirm') {
      if (row.status !== 'pending_email' || row.applicant.email !== token.email)
        throw svc.fail('Solicita un enlace actualizado.');
      row.applicant.confirmedAt = new Date();
      row.status = 'pending_review';
      await svc.event(row, 'email_confirmed', session, { from: 'pending_email', to: row.status });
      await save(row, session);
    }
    const access = await svc.ticket(row, 'session', row.applicant.email, session);
    return { row, access };
  });
  reply(res, {
    data: svc.publicView(result.row),
    session: result.access.raw,
    message: 'Puedes consultar y responder esta solicitud.',
  });
};
exports.recover = async (req, res) => {
  const d = parse(z.strictObject({ reference: z.string().uuid(), email }), req.body),
    cfg = req.app.locals.config;
  s.mailReady(cfg);
  await s.quota(cfg, 'registration-recover-ip', req.ip, 10, 3600000);
  await s.quota(cfg, 'registration-recover-email', d.email, 3, 3600000);
  const result = await Request.db.transaction(async (session) => {
    const row = await Request.findOne({
      reference: d.reference,
      'applicant.email': d.email,
      noContact: { $ne: true },
      anonymizedAt: { $exists: false },
    }).session(session);
    if (!row) return null;
    await Access.deleteMany({ request: row._id, kind: { $in: ['confirm', 'access'] } }).session(
      session,
    );
    const mail = await svc.prepareMail(
      req,
      row,
      'access',
      d.email,
      session,
    );
    await save(row, session);
    await svc.event(row, 'access_requested', session);
    return { row, mail };
  });
  if (result) await svc.deliver(req, result.row._id, result.mail);
  reply(res, {
    message:
      'Si los datos corresponden y el contacto está habilitado, recibirás un enlace. Revisa también spam.',
  });
};
exports.track = async (req, res) => {
  const { row } = await svc.authorize(sessionToken(req), 'session');
  reply(res, { data: svc.publicView(row) });
};
exports.respond = async (req, res) => {
  const d = parse(
    z.strictObject({
      version,
      action: z.enum(['reply', 'change_email', 'withdraw', 'no_contact', 'delete']),
      text: z.string().trim().max(3000).default(''),
      email: email.optional(),
    }),
    req.body,
  );
  let mail;
  const row = await Request.db.transaction(async (session) => {
    const { row } = await svc.authorize(sessionToken(req), 'session', session);
    check(row, d.version);
    const from = row.status;
    if (d.action === 'change_email') {
      if (row.applicant.confirmedAt || row.status !== 'pending_email' || !d.email)
        throw svc.fail('Solo puedes corregir el correo antes de confirmarlo.');
      await s.quota(req.app.locals.config, 'registration-email', d.email, 3, 3600000);
      row.applicant.email = d.email;
      await Access.deleteMany({ request: row._id, kind: { $in: ['confirm', 'access'] } }).session(
        session,
      );
      mail = await svc.prepareMail(req, row, 'access', d.email, session);
      row.provenance.push({
        field: 'applicant.email',
        source: 'applicant_correction',
        at: new Date(),
      });
    } else if (d.action === 'reply') {
      if (
                !['pending_email', 'pending_review', 'contacted'].includes(row.status) ||
        !d.text
      )
        throw svc.fail('No puedes responder en el estado actual.');
      row.status = 'pending_review';
    } else {
      row.privacyRequests.push({ kind: d.action, requestedAt: new Date(), reason: d.text });
      if (d.action !== 'delete' || row.status !== 'approved') {
        if (row.status !== 'approved') row.status = 'closed';
      }
      if (['no_contact', 'delete', 'withdraw'].includes(d.action)) {
        row.noContact = true;
        for (const p of row.representatives) {
          p.noContact = true;
          if (p.invitationStatus === 'pending') p.invitationStatus = 'revoked';
        }
        await Access.deleteMany({ request: row._id, kind: { $ne: 'session' } }).session(session);
        row.mailOutbox = [];
        await svc.cancelQueued(row, session);
      }
    }
    await svc.event(row, d.action, session, { from, to: row.status, reason: d.text });
    await save(row, session);
    return row;
  });
  if (mail) await svc.deliver(req, row._id, mail);
  reply(res, {
    data: svc.publicView(row),
    message:
      'Solicitud actualizada. La retirada no elimina iglesias ni revoca permisos ya asignados.',
  });
};
exports.list = async (req, res) => {
  const d = parse(
      z.strictObject({
        page: z.coerce.number().int().min(1).max(10000).default(1),
        status: z
          .enum([
            'received',
            'pending_email',
            'pending_review',
            'contacted',
            'approved',
            'rejected',
            'duplicate',
            'closed',
          ])
          .optional(),
        q: z.string().trim().max(120).optional(),
      }),
      req.query,
    ),
    filter = d.status ? { status: d.status === 'pending_review' ? { $in: ['pending_email', 'pending_review'] } : d.status } : {};
  if (d.q) {
    const pattern = new RegExp(escapeSearch(d.q), 'i');
    filter.$or = [
      { 'church.name': pattern },
      { 'applicant.email': pattern },
      { reference: pattern },
    ];
  }
  const [data, total, counts] = await Promise.all([
    Request.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((d.page - 1) * 20)
      .limit(20),
    Request.countDocuments(filter),
    Request.aggregate([{ $group: { _id: { $cond: [{ $eq: ['$status', 'pending_email'] }, 'pending_review', '$status'] }, total: { $sum: 1 } } }]),
  ]);
  reply(res, {
    data,
    pagination: { page: d.page, total, limit: 20 },
    counts: Object.fromEntries(counts.map((c) => [c._id, c.total])),
  });
};
exports.detail = async (req, res) => {
  const row = await Request.findById(requestId(req));
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Solicitud no encontrada.');
  const events = await Event.find({ request: row._id }).sort({ at: -1 }).limit(200);
  reply(res, { data: row, events });
};
exports.candidates = async (req, res) => {
  const d = parse(
      z.strictObject({ requestId: id, q: z.string().trim().max(200).optional() }),
      req.query,
    ),
    row = await Request.findById(d.requestId);
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Solicitud no encontrada.');
  reply(res, { data: await svc.candidates(row, d.q), limit: 100 });
};
exports.target = async (req, res) => {
  const c = await svc.primary(requestId(req)),
    team = await User.find({ _id: { $in: c.representatives } })
      .select('name email active')
      .lean();
  reply(res, {
    data: {
      team: team.map((u) => ({
        ...u,
        subrole:
          c.representativeRoles.find((r) => String(r.user) === String(u._id))?.subrole ||
          'administrator',
      })),
      _id: c._id,
      name: c.identification.name,
      address: c.location.address,
      commune: c.location.commune,
      city: c.location.city,
      website: c.contact?.website || '',
      version: c.metadata.version,
      active: c.active,
      status: c.metadata.dataStatus,
      teamSize: c.representatives.length,
    },
  });
};
exports.review = async (req, res) => {
  const d = parse(
    z.strictObject({
      version,
      status: z.enum(['pending_review', 'contacted', 'rejected', 'duplicate', 'closed']),
      reason: text(2000),
      publicMessage: z.string().trim().max(2000).default(''),
      churchId: id.optional(),
      newChurch: z.boolean().default(false),
      duplicateOf: id.optional(),
    }),
    req.body,
  );
  const row = await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    check(row, d.version);
    if (row.anonymizedAt || row.status === 'approved')
      throw svc.fail('La solicitud ya fue resuelta.');
    if (row.noContact && d.status !== 'closed')
      throw svc.fail('La persona retiró o detuvo el trámite.');
    if (d.churchId && d.newChurch) throw svc.fail('Selecciona un único destino.');
    if (d.status === 'duplicate') {
      if (
        !d.duplicateOf ||
        d.duplicateOf === String(row._id) ||
        !(await Request.exists({
          _id: d.duplicateOf,
          status: { $nin: ['duplicate', 'closed', 'rejected'] },
        }).session(session))
      )
        throw svc.fail('Selecciona una solicitud principal vigente.');
      row.duplicateOf = d.duplicateOf;
    } else row.duplicateOf = undefined;
    if (d.churchId) {
      const c = await svc.primary(d.churchId, session);
      row.identityReview = {
        suggestedChurchId: row.identityReview.suggestedChurchId,
        status: 'matched_existing',
        churchId: c._id,
        targetVersion: c.metadata.version,
        reason: d.reason,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      };
    }
    if (d.newChurch)
      row.identityReview = {
        status: 'new_church_confirmed',
        reason: d.reason,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      };
    const from = row.status;
    row.status = d.status;
    row.publicMessage = d.publicMessage;
    await svc.event(row, 'administrative_review', session, {
      actor: req.user._id,
      from,
      to: row.status,
      reason: d.reason,
      publicMessage: d.publicMessage,
    });
    await save(row, session);
    return row;
  });
  reply(res, { data: row });
};
const fieldMap = {
  name: 'identification.name',
  address: 'location.address',
  commune: 'location.commune',
  city: 'location.city',
  website: 'contact.website',
};
async function registrationDraft(row, coordinates, actor, session) {
  if (!coordinates) throw svc.fail('Confirma coordenadas reales antes de crear el borrador.');
  const c = new Church({
    identification: { name: row.church.name },
    location: {
      address: row.church.address,
      commune: row.church.commune,
      city: row.church.city,
      coordinates: { type: 'Point', coordinates: coordinates },
    },
    contact: { website: row.church.website || undefined },
    createdBy: actor._id,
    updatedBy: actor._id,
    metadata: { dataStatus: 'draft', version: 0 },
    representatives: [],
    representativeRoles: [],
  });
  const candidates = await svc.candidates(row);
  if (
    candidates.some(
      (v) =>
        v.signals.includes('Nombre coincidente') &&
        v.signals.includes('Dirección coincidente') &&
        v.signals.includes('Comuna coincidente'),
    )
  )
    throw svc.fail(
      'Existe una ficha con el mismo nombre y ubicación. Convalídala antes de crear otra.',
    );
  const key = require('node:crypto')
    .createHash('sha256')
    .update([row.church.name, row.church.address, row.church.commune].map(svc.norm).join('|'))
    .digest('hex');
  const Identity = require('../models/church-registration-identity.model');
  if (await Identity.exists({ _id: key }).session(session))
    throw svc.fail('Otra solicitud ya creó esta iglesia. Busca su ficha.');
  await Identity.create([{ _id: key, request: row._id, church: c._id }], { session });
  return c;
}

exports.queueAuthority = async (req, res) => {
  const d = parse(z.strictObject({ version, coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional() }), req.body);
  await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    if (row?.outreachInvitation) return;
    check(row, d.version);
    const contact = row.church.authorityContact;
    if (!contact?.authorized || !contact.email || row.noContact || row.anonymizedAt || !['pending_email', 'pending_review', 'contacted'].includes(row.status))
      throw svc.fail('La solicitud necesita un correo autorizado y una revisión vigente.');
    if (row.identityReview.status === 'new_church_confirmed') {
      const church = await registrationDraft(row, d.coordinates, req.user, session);
      await church.save({ session });
      row.identityReview.status = 'matched_existing';
      row.identityReview.churchId = church._id;
      row.identityReview.targetVersion = church.metadata.version;
    }
    if (row.identityReview.status !== 'matched_existing') throw svc.fail('Convalida primero la identidad de la iglesia.');
    const church = await svc.primary(row.identityReview.churchId, session);
    if (church.metadata.version !== row.identityReview.targetVersion) throw svc.fail('La ficha cambió. Repite la convalidación.');
    const invitation = await require('../services/church-outreach.service').create({
      churchId: church._id, recipient: { email: contact.email, name: contact.name },
      contactSource: { kind: 'direct_contact', evidence: row.reference, collectedAt: row.createdAt },
    }, req.user, { session, registration: row });
    row.outreachInvitation = invitation._id;
    await svc.event(row, 'authority_queued', session, { actor: req.user._id, reason: 'Contacto representativo agregado a Make.' });
    await save(row, session);
  });
  reply(res, { message: 'El correo de inscripción está en la cola de Make.' });
};
exports.approve = async (req, res) => {
  const d = parse(
    z.strictObject({
      version,
      authorization: z.literal(true),
      reason: text(2000),
      targetVersion: version.optional(),
      targetId: id.optional(),
      acknowledgeInactive: z.boolean().default(false),
      fields: z
        .array(z.enum(['name', 'address', 'commune', 'city', 'website']))
        .max(5)
        .default([]),
      coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional(),
      team: z.array(z.strictObject({ email, subrole })).min(1).max(20),
    }),
    req.body,
  );
  const row = await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    if (row?.status === 'approved') return row;
    check(row, d.version);
    if (
            !['pending_email', 'pending_review', 'contacted'].includes(row.status) ||
      row.noContact
    )
      throw svc.fail('La solicitud no está disponible para aprobar.');
    const allowed = new Set([row.applicant.email, ...row.representatives.map((p) => p.email)]);
    if (
      new Set(d.team.map((p) => p.email)).size !== d.team.length ||
      d.team.some((p) => !allowed.has(p.email)) ||
      !d.team.some((p) => p.email === row.applicant.email && p.subrole === 'administrator')
    )
      throw svc.fail(
        'Incluye a la persona solicitante como administradora y solo correos propuestos, sin repetirlos.',
      );
    let c, mode;
    if (row.identityReview.status === 'matched_existing') {
      c = await svc.primary(row.identityReview.churchId, session);
      if (
        d.targetId !== String(c._id) ||
        String(c._id) !== String(row.identityReview.churchId) ||
        d.targetVersion !== c.metadata.version ||
        row.identityReview.targetVersion !== c.metadata.version
      )
        throw svc.fail('La iglesia cambió. Repite la convalidación.', 'STALE_VERSION');
      if (!c.active && !d.acknowledgeInactive)
        throw svc.fail(
          'Revisa expresamente el motivo de inactividad. No se restaurará automáticamente.',
        );
      mode = 'existing';
    } else if (row.identityReview.status === 'new_church_confirmed') {
      c = await registrationDraft(row, d.coordinates, req.user, session);
      mode = 'new';
    } else throw svc.fail('Resuelve primero la identidad de la iglesia.');
    // Changing an address requires fresh coordinates; never silently keep the previous location.
    if (
      mode === 'existing' &&
      d.fields.some((f) => ['address', 'commune', 'city'].includes(f)) &&
      !d.coordinates
    )
      throw svc.fail('Confirma coordenadas al cambiar la ubicación.');
    for (const f of d.fields) c.set(fieldMap[f], row.church[f] || undefined);
    if (
      d.coordinates &&
      (mode === 'new' || d.fields.some((f) => ['address', 'commune', 'city'].includes(f)))
    )
      c.location.coordinates = { type: 'Point', coordinates: d.coordinates };
    if (mode === 'existing' && d.fields.length) c.metadata.dataStatus = 'draft';
    c.metadata.version++;
    c.updatedBy = req.user._id;
    await c.save({ session });
    if (row.outreachInvitation) {
      const OutreachInvitation = require('../models/church-outreach-invitation.model'),
        outreach = await OutreachInvitation.findOne({
          _id: row.outreachInvitation,
          registration: row._id,
          church: c._id,
          initialChannel: 'make',
          lifecycle: 'ready',
          expiresAt: { $gt: new Date() },
          trashedAt: null,
        }).session(session);
      if (outreach && !outreach.noContact?.requested) {
        const target = await require('../services/church-outreach.service').inspectTarget(
          c._id,
          session,
        );
        if (target.state === 'available') {
          outreach.targetReview = {
            state: 'confirmed',
            fingerprint: target.fingerprint,
            churchVersion: target.churchVersion,
            name: target.name,
            active: target.active,
            teamSize: target.teamSize,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            reason: 'Destino actualizado como parte de la aprobación de la inscripción.',
          };
          outreach.version++;
          outreach.updatedBy = req.user._id;
          await outreach.save({ session });
          await require('../models/church-outreach-event.model').create(
            [
              {
                invitation: outreach._id,
                actor: req.user._id,
                actorType: 'admin',
                action: 'target_reviewed',
                from: 'confirmed',
                to: 'confirmed',
                reason: 'Destino sincronizado al aprobar la inscripción vinculada.',
                invitationVersion: outreach.version,
                churchVersion: target.churchVersion,
              },
            ],
            { session },
          );
        }
      }
    }
    await Church.updateOne(
      { _id: c._id },
      {
        $push: {
          registrationSources: {
            request: row._id,
            at: new Date(),
            fields: mode === 'new' ? Object.keys(fieldMap) : d.fields,
            actor: req.user._id,
          },
        },
      },
      { session },
    );
    const from = row.status;
    row.status = 'approved';
    row.approval = {
      churchId: c._id,
      mode,
      at: new Date(),
      by: req.user._id,
      fields: mode === 'new' ? Object.keys(fieldMap) : d.fields,
    };
    row.representationReview = {
      approved: true,
      reason: d.reason,
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
    };
    row.publicMessage =
      'Inscripción aprobada. Los representantes deben aceptar individualmente su invitación. La ficha conserva su proceso de revisión y publicación.';
    for (const selected of d.team) {
      let p = row.representatives.find((p) => p.email === selected.email);
      if (!p) {
        row.representatives.push({ email: selected.email, proposedSubrole: selected.subrole });
        p = row.representatives[row.representatives.length - 1];
      }
      p.approvedSubrole = selected.subrole;
      p.invitationStatus = 'ready';
    }
    await svc.event(row, 'approved', session, {
      actor: req.user._id,
      from,
      to: 'approved',
      reason: d.reason,
      fields: row.approval.fields,
      publicMessage: row.publicMessage,
    });
    await save(row, session);
    return row;
  });
  reply(res, {
    data: row,
    message:
      'Aprobada. Envía las invitaciones desde el equipo; no se asignan permisos sin aceptación.',
  });
};
exports.invite = async (req, res) => {
  const d = parse(z.strictObject({ version, participant: id }), req.body);
  await s.quota(
    req.app.locals.config,
    'registration-invite-admin',
    String(req.user._id),
    30,
    3600000,
  );
  const result = await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    check(row, d.version);
    const p = row.representatives.id(d.participant);
    if (
      row.status !== 'approved' ||
      row.noContact ||
      !p?.approvedSubrole ||
      p.noContact ||
      ['accepted', 'declined', 'revoked'].includes(p.invitationStatus)
    )
      throw svc.fail('La invitación no está disponible.');
    await s.quota(req.app.locals.config, 'registration-invite-email', p.email, 3, 3600000);
    await Access.deleteMany({ request: row._id, participant: p._id, kind: 'invite' }).session(
      session,
    );
    p.invitationStatus = 'pending';
    const mail = await svc.prepareMail(req, row, 'invite', p.email, session, p._id);
    await svc.event(row, 'invitation_issued', session, { actor: req.user._id });
    await save(row, session);
    return { row, p, mail };
  });
  const delivery = await svc.deliver(req, result.row._id, result.mail, result.p._id);
  reply(res, {
    delivery,
    message:
      delivery === 'failed' ? 'No se pudo entregar. Puedes reintentar.' : 'Invitación preparada.',
  });
};
exports.invitation = async (req, res) => {
  const d = parse(z.strictObject({ token: rawToken }), req.body),
    { row, token } = await svc.authorize(d.token, 'invite'),
    p = row.representatives.id(token.participant);
  if (
    row.status !== 'approved' ||
    row.noContact ||
    !p ||
    p.noContact ||
    p.invitationStatus !== 'pending'
  )
    throw svc.fail('La invitación fue retirada.');
  reply(res, { churchName: row.church.name, email: p.email, subrole: p.approvedSubrole });
};
exports.decline = async (req, res) => {
  const d = parse(
    z.strictObject({ token: rawToken, noContact: z.boolean().default(true) }),
    req.body,
  );
  await Request.db.transaction(async (session) => {
    const { row, token } = await svc.authorize(d.token, 'invite', session),
      p = row.representatives.id(token.participant);
    if (!p || p.invitationStatus !== 'pending') throw svc.fail('La invitación ya fue resuelta.');
    p.invitationStatus = 'declined';
    p.noContact = d.noContact;
    p.confirmationStatus = 'confirmed';
    p.confirmedAt = new Date();
    await Access.deleteMany({ request: row._id, participant: p._id }).session(session);
    await svc.event(row, 'invitation_declined', session);
    await save(row, session);
  });
  reply(res, { message: 'Invitación rechazada. No se concedieron permisos.' });
};
exports.accept = async (req, res) => {
  const d = parse(z.strictObject({ token: rawToken, accept: z.literal(true) }), req.body);
  const accepted = await Request.db.transaction(async (session) => {
    const { row, token } = await svc.authorize(d.token, 'invite', session),
      p = row.representatives.id(token.participant);
    if (
      row.status !== 'approved' ||
      row.noContact ||
      !p ||
      p.noContact ||
      p.invitationStatus !== 'pending' ||
      req.user.email !== p.email
    )
      throw svc.fail('Inicia sesión con el correo destinatario de una invitación vigente.');
    const u = await User.findOne({ _id: req.user._id, email: p.email, active: true }).session(
      session,
    );
    if (!u) throw svc.fail('Cuenta no disponible.');
    const c = await svc.primary(row.approval.churchId, session);
    if (String(c._id) !== String(row.approval.churchId))
      throw svc.fail('La iglesia cambió. Solicita una revisión administrativa.');
    const existing = c.representatives.some((v) => String(v) === String(u._id));
    if (!existing) {
      if (c.representatives.length >= 20) throw svc.fail('El equipo alcanzó 20 representantes.');
      if (
        p.approvedSubrole !== 'administrator' &&
        !c.representatives.some(
          (v) =>
            (c.representativeRoles.find((r) => String(r.user) === String(v))?.subrole ||
              'administrator') === 'administrator',
        )
      )
        throw svc.fail('Primero debe aceptar una persona administradora.');
      c.representatives.push(u._id);
      c.representativeRoles.push({ user: u._id, subrole: p.approvedSubrole });
      c.metadata.version++;
      c.updatedBy = row.approval.by;
      c.teamAudit.push({
        actor: row.approval.by,
        at: new Date(),
        user: u._id,
        subrole: p.approvedSubrole,
        action: 'registration_accept',
      });
      c.teamAudit = c.teamAudit.slice(-200);
      await c.save({ session });
    }
    // Existing permissions are deliberately preserved; the team editor handles explicit changes.
    if (u.role === 'user') {
      u.role = 'representative';
      await User.updateOne(
        { _id: u._id },
        { $set: { role: 'representative' }, $inc: { sessionVersion: 1 } },
        { session },
      );
    }
    p.userId = u._id;
    p.confirmedAt = new Date();
    p.confirmationStatus = 'confirmed';
    p.invitationStatus = 'accepted';
    p.acceptanceConsent = {
      purpose: 'church_representation',
      textVersion: '1',
      acceptedAt: new Date(),
    };
    p.assignedAt = new Date();
    if (p.email === row.applicant.email) row.applicant.userId = u._id;
    await Access.deleteMany({ request: row._id, participant: p._id }).session(session);
    await svc.event(row, 'invitation_accepted', session, { actor: u._id });
    await save(row, session);
    return {
      churchName: c.identification.name,
      representativeName: u.name,
      email: u.email,
      subrole: p.approvedSubrole,
      reference: row.reference,
    };
  });
  await require('../services/admin-notification.service').send(
    req,
    'Representante activó su acceso · ' + accepted.churchName,
    [
      'Una persona aceptó la invitación y ya forma parte del equipo de la iglesia.',
      'Iglesia: ' + accepted.churchName,
      'Referencia de inscripción: ' + accepted.reference,
      'Nombre: ' + (accepted.representativeName || 'Sin nombre'),
      'Correo: ' + accepted.email,
      'Función asignada: ' + accepted.subrole,
    ],
    '/#/administracion/inscripciones',
  );
  reply(res, {
    message:
      'Participación aceptada. Vuelve a iniciar sesión para actualizar tus permisos. Las asignaciones previas se conservan.',
  });
};
exports.privacy = async (req, res) => {
  const d = parse(
    z.strictObject({
      version,
      privacyId: id,
      resolution: text(2000),
      anonymize: z.boolean().default(false),
    }),
    req.body,
  );
  await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    check(row, d.version);
    const p = row.privacyRequests.id(d.privacyId);
    if (!p || p.resolvedAt) throw svc.fail('Petición no disponible.');
    if (d.anonymize && p.kind !== 'delete')
      throw svc.fail('La anonimización requiere una petición de eliminación.');
    p.resolvedAt = new Date();
    p.resolution = d.resolution;
    p.actor = req.user._id;
    if (d.anonymize) {
      row.noContact = true;
      row.anonymizedAt = new Date();
      row.applicant = {};
      row.confirmation = {};
      row.representatives = [];
      row.comments = '';
      row.church = { name: 'Solicitud anonimizada' };
      row.history = [];
      row.provenance = [];
      row.consents = [];
      row.publicMessage = '';
      row.identityReview.reason = undefined;
      row.representationReview.reason = undefined;
      row.privacyRequests = row.privacyRequests.map((v) => ({
        kind: v.kind,
        requestedAt: v.requestedAt,
        resolvedAt: v.resolvedAt,
        resolution: 'Atendida; datos personales retirados.',
      }));
      row.mailOutbox = [];
      await svc.cancelQueued(row, session);
      await Access.deleteMany({ request: row._id }).session(session);
      await Event.updateMany(
        { request: row._id },
        { $unset: { reason: 1, publicMessage: 1, actor: 1 } },
      ).session(session);
    }
    await svc.event(row, d.anonymize ? 'anonymized' : 'privacy_resolved', session, {
      actor: req.user._id,
    });
    await save(row, session);
  });
  reply(res, {
    message: 'Petición atendida. No se modificaron las iglesias ni las cuentas vinculadas.',
  });
};

exports.notify = async (req, res) => {
  const d = parse(z.strictObject({ version }), req.body);
  await s.quota(req.app.locals.config, 'registration-notify', String(req.user._id), 20, 3600000);
  const result = await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    check(row, d.version);
    if (row.anonymizedAt || row.noContact) throw svc.fail('El contacto está detenido.');
    await s.quota(
      req.app.locals.config,
      'registration-recover-email',
      row.applicant.email,
      3,
      3600000,
    );
    await Access.deleteMany({ request: row._id, kind: { $in: ['access', 'confirm'] } }).session(
      session,
    );
    const mail = await svc.prepareMail(
      req,
      row,
      'access',
      row.applicant.email,
      session,
    );
    await svc.event(row, 'applicant_notified', session, { actor: req.user._id });
    await save(row, session);
    return { row, mail };
  });
  reply(res, {
    delivery: await svc.deliver(req, result.row._id, result.mail),
    message: 'Comunicación procesada; revisa el estado de entrega.',
  });
};

exports.revoke = async (req, res) => {
  const d = parse(z.strictObject({ version, participant: id }), req.body);
  await Request.db.transaction(async (session) => {
    const row = await Request.findById(requestId(req)).session(session);
    check(row, d.version);
    const p = row.representatives.id(d.participant);
    if (!p || p.invitationStatus === 'accepted')
      throw svc.fail('Para retirar permisos ya asignados utiliza la gestión de equipo.');
    p.invitationStatus = 'revoked';
    await Access.deleteMany({ request: row._id, participant: p._id }).session(session);
    await svc.event(row, 'invitation_revoked', session, { actor: req.user._id });
    await save(row, session);
  });
  reply(res, { message: 'Invitación revocada; no se retiraron permisos existentes.' });
};
