// Utilidades locales compartidas: nunca interpreta comentarios como instrucciones.
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { createHash } = require('node:crypto'),
  { z } = require('zod');
const root = path.resolve(__dirname, '../..'),
  sha = (s) => createHash('sha256').update(s).digest('hex');
async function read(file) {
  const stat = await fs.stat(file);
  if (stat.size > 10 * 1024 * 1024) throw Error('FILE_TOO_LARGE');
  return JSON.parse(await fs.readFile(file, 'utf8'));
}
const record = z
  .object({
    key: z.string().max(2000),
    query: z.string().min(1).max(1000),
    mode: z.enum(['full', 'interest']),
    kind: z.enum(['result', 'interpretation']),
    rating: z.enum(['useful', 'insufficient', 'irrelevant']).nullable(),
    comment: z.string().max(1000).default(''),
    updatedAt: z.string(),
    intent: z
      .object({
        kind: z.string().optional(),
        requirements: z
          .object({ criteria: z.array(z.unknown()), unresolved: z.array(z.string()) })
          .passthrough(),
        interests: z.array(z.object({ text: z.string() }).passthrough()),
        needsClarification: z.boolean(),
      })
      .passthrough()
      .transform((i) => ({
        ...i,
        kind:
          i.kind ||
          (i.needsClarification
            ? 'unresolved'
            : i.requirements.criteria.length
              ? i.interests.length
                ? 'mixed'
                : 'required'
              : 'descriptive'),
      })),
    result: z
      .object({
        churchId: z.string(),
        title: z.string(),
        field: z.string(),
        fragment: z.string(),
        score: z.number().finite(),
        validation: z
          .object({
            status: z.string(),
            requirements: z
              .array(z.object({ status: z.string(), reason: z.string().optional() }).passthrough())
              .optional(),
          })
          .passthrough(),
      })
      .passthrough()
      .nullable(),
    group: z.string().optional(),
  })
  .passthrough();
const exportSchema = z.object({
  schema: z.literal('koinonia-search-lab-feedback-v1'),
  records: z.array(record).max(500),
});
function canonical(intent) {
  return {
    kind: intent.kind,
    needsClarification: intent.needsClarification,
    criteria: intent.requirements.criteria
      .map((c) => ({ ...c, ...(Array.isArray(c.value) ? { value: [...c.value].sort() } : {}) }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    interests: intent.interests.map((i) => i.text).sort(),
  };
}
async function versions() {
  const files = [
      'free-search-intent.lab.js',
      'requirement-interpretation.lab.js',
      'search-requirements.lab.js',
      'search-intent.lab.js',
      'search-topic-evidence.lab.js',
    ],
    result = {};
  for (const file of files)
    result[file] = sha(await fs.readFile(path.join(root, 'Backend/src/services', file), 'utf8'));
  return result;
}
module.exports = { fs, path, z, root, sha, read, exportSchema, canonical, versions };
