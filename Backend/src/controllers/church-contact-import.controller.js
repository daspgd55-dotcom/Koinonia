const { z, parse } = require('../validation/schemas'),
  svc = require('../services/church-contact-import.service'),
  Batch = require('../models/church-contact-import.model');
const text = z.string().trim().max(1000).default(''),
  row = z.strictObject({
    row: z.number().int().min(1),
    name: text,
    email: text,
    phone: text,
    website: text,
    facebook: text,
    instagram: text,
    youtube: text,
    commune: text,
    address: text,
  });
const fields = {
  source: z.string().trim().min(1).max(200),
  rows: z
    .array(row)
    .min(1)
    .max(500)
    .refine(
      (rows) => new Set(rows.map((r) => r.row)).size === rows.length,
      'No repitas números de fila',
    ),
};
const preview = z.strictObject(fields),
  confirm = z.strictObject({
    ...fields,
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    selectedRows: z
      .array(z.number().int().min(1))
      .min(1)
      .max(500)
      .refine((v) => new Set(v).size === v.length),
  });
exports.preview = async (req, res) =>
  res.set('Cache-Control', 'no-store').json(await svc.preview(parse(preview, req.body)));
exports.confirm = async (req, res) => {
  const batch = await svc.confirm(parse(confirm, req.body), req.user);
  res.set('Cache-Control', 'no-store').json({ id: batch._id, count: batch.associations.length });
};
exports.list = async (req, res) =>
  res.set('Cache-Control', 'no-store').json({
    data: await Batch.find()
      .select(
        'source createdAt associations.sourceRow associations.church associations.name associations.recipients associations.invalidEmails',
      )
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  });

const resolution = z
  .strictObject({
    source: fields.source,
    row,
    mode: z.enum(['update', 'create']),
    churchId: z
      .string()
      .regex(/^[a-f0-9]{24}$/i)
      .optional(),
    fingerprint: z.string().optional(),
    digest: z.string().optional(),
    fields: z
      .array(
        z.enum([
          'email',
          'phone',
          'website',
          'facebook',
          'instagram',
          'youtube',
          'commune',
          'address',
        ]),
      )
      .min(1)
      .max(8),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.mode === 'create' &&
      (!v.row.name || !v.row.commune || v.latitude === undefined || v.longitude === undefined)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Para crear se requieren nombre, comuna, latitud y longitud reales.',
      });
    if (
      v.row.email
        .split(/[;,\s]+/)
        .filter(Boolean)
        .some((e) => !z.string().email().safeParse(e).success)
    )
      ctx.addIssue({ code: 'custom', message: 'Corrige los correos inválidos antes de resolver.' });
  });
exports.resolve = async (req, res) => {
  const batch = await svc.resolve(parse(resolution, req.body), req.user);
  res
    .set('Cache-Control', 'no-store')
    .json({ id: batch._id, churchId: batch.associations[0].church });
};
