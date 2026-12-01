const fs = require('node:fs/promises'),
  { mongoReader } = require('../src/services/semantic/local-repository'),
  { prepareChurch } = require('../src/services/church-embedding-document.lab');
(async () => {
  require('node:dns').setServers(['1.1.1.1']);
  const plan = JSON.parse(await fs.readFile('outputs/search-sample-v2/preview.json', 'utf8')).plan,
    env = require('dotenv').parse(await fs.readFile('Backend/.env', 'utf8')),
    rows = await mongoReader(env.MONGO_URI)(
      plan.source.selection.map((x) => x.id),
      AbortSignal.timeout(20000),
    ),
    live = new Map(rows.flatMap(prepareChurch).map((d) => [d._id, d]));
  const result = {
    database: plan.database,
    selected: plan.source.selection.length,
    found: rows.length,
    previewDocuments: plan.items.length,
    stillMatching: plan.items.filter((d) => live.get(d._id)?.textHash === d.textHash).length,
    mode: 'read-only-preview-no-embeddings',
  };
  await fs.writeFile('outputs/search-lab-v2-qa/source-check.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
})().catch(() => {
  console.error('SOURCE_CHECK_FAILED');
  process.exitCode = 1;
});
