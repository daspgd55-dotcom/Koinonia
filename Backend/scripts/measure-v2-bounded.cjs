const fs = require('node:fs/promises'),
  { createHash } = require('node:crypto'),
  emb = require('../src/services/local-embeddings.lab');
const sha = (s) => createHash('sha256').update(s).digest('hex');
(async () => {
  const dir = 'outputs/search-sample-v2/measurement-2026-11-28';
  await fs.mkdir(dir, { recursive: true });
  const raw = await fs.readFile('outputs/search-sample-v2/preview.json', 'utf8'),
    { plan, planHash } = JSON.parse(raw);
  if (
    sha(JSON.stringify(plan)) !== planHash ||
    plan.database !== 'koinonia_synthetic_test_v2_local'
  )
    throw Error('INVALID_PREVIEW');
  const sorted = [...plan.items].sort(
      (a, b) => a.text.length - b.text.length || a._id.localeCompare(b._id),
    ),
    chosen = [];
  const add = (d) => {
    if (d && !chosen.includes(d) && chosen.length < 12) chosen.push(d);
  };
  for (const d of sorted.filter((d) => d.source.field === 'identification.description')) add(d);
  for (const field of [
    'community.activities',
    'community.ministries',
    'doctrine.characteristics',
    'community.targetGroups',
    'christianIdentity.denomination',
    'location.commune',
  ])
    add(sorted.filter((d) => d.source.field === field).at(-1));
  for (let i = 0; chosen.length < 12 && i < sorted.length; i++)
    add(sorted[Math.floor((i * (sorted.length - 1)) / 11)]);
  const model = await emb.inventory('http://127.0.0.1:11435');
  if (JSON.stringify(model) !== JSON.stringify(plan.model)) throw Error('MODEL_MISMATCH');
  for (const d of chosen) if (sha(d.text) !== d.textHash) throw Error('TEXT_CHANGED');
  await fs.writeFile(
    dir + '/selection.json',
    JSON.stringify(
      {
        planHash,
        model,
        sourceStatus: 'historical-preview-not-refreshed-missing-env',
        items: chosen,
      },
      null,
      2,
    ),
  );
  const batches = [];
  for (let i = 0; i < chosen.length; i += 4) {
    const docs = chosen.slice(i, i + 4),
      r = await emb.embed(docs, 'document');
    batches.push({
      characters: docs.reduce((n, d) => n + emb.inputText(d, 'document').length, 0),
      ...r.metrics,
    });
    await fs.writeFile(
      dir + '/progress.json',
      JSON.stringify({ completed: i + docs.length, batches }, null, 2),
    );
    console.log(JSON.stringify({ completed: i + docs.length, elapsedMs: r.metrics.elapsedMs }));
  }
  if (JSON.stringify(await emb.inventory('http://127.0.0.1:11435')) !== JSON.stringify(model))
    throw Error('MODEL_CHANGED');
  const totalChars = plan.items.reduce((n, d) => n + emb.inputText(d, 'document').length, 0),
    warm = batches.slice(1),
    warmMs = warm.reduce((n, b) => n + b.elapsedMs, 0),
    warmChars = warm.reduce((n, b) => n + b.characters, 0),
    report = {
      at: new Date().toISOString(),
      model,
      planHash,
      sourceStatus: 'historical-preview-not-refreshed-missing-env',
      documents: chosen.length,
      batches,
      totalCorpus: plan.items.length,
      totalInputCharacters: totalChars,
      estimateMsByCharacters: (totalChars * warmMs) / warmChars,
      estimateMsByDocuments: (plan.items.length * warmMs) / 8,
      limitations: [
        '12 non-random documents, no retrieval evaluation',
        'First batch includes possible model loading',
        'Estimate excludes MongoDB and final validation',
        'No full corpus or vectors activated',
      ],
    };
  await fs.writeFile(dir + '/report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
})().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
