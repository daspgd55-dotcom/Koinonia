const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '../..'),
  base = '../src/services/';
const { database, mongoReader } = require(base + 'semantic/local-repository');
const { eligible } = require(base + 'church-embedding-document.lab');
const { evaluateChurch } = require(base + 'search-requirements.lab');
async function main() {
  if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const corpus = require('../../outputs/search-sample-v2/active-vectors.json'),
    ids = [...new Set(corpus.items.map((i) => i.churchId))];
  const uri = require('dotenv').parse(fs.readFileSync(path.join(root, 'Backend/.env'))).MONGO_URI;
  const rows = await mongoReader(uri)(ids, AbortSignal.timeout(20000)),
    visible = rows.filter(eligible),
    coverage = {};
  for (const key of ['ramp', 'accessibleRestroom', 'elevator', 'signLanguage']) {
    const counts = { yes: 0, no: 0, partial: 0, hidden: 0, missing: 0 };
    for (const raw of visible) {
      const {
        requirements: [fact],
      } = evaluateChurch(raw, {
        criteria: [
          { field: 'location.accessibilityDetails.' + key, value: 'yes', polarity: 'include' },
        ],
        unresolved: [],
      });
      const hidden =
        raw.privateFields?.accessibilityDetails ?? raw.privateFields?.accessibilityLevel;
      const state = hidden
        ? 'hidden'
        : { explicit_yes: 'yes', explicit_no: 'no', partial_requires_clarification: 'partial' }[
            fact.reason
          ] || 'missing';
      counts[state]++;
    }
    coverage[key] = counts;
  }
  const out = {
    checkedAt: new Date().toISOString(),
    database,
    planHash: corpus.planHash,
    sampled: ids.length,
    eligible: visible.length,
    coverage,
  };
  fs.writeFileSync(
    path.join(root, 'outputs/search-sample-v2/accessibility-coverage.json'),
    JSON.stringify(out, null, 2),
  );
  console.log(out);
}
main().catch((e) => {
  console.error(e.code || e.name);
  process.exitCode = 1;
});
