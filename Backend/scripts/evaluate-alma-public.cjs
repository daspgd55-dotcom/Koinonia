const fs = require('node:fs');
const path = require('node:path');
const repo = require('../src/services/semantic/local-repository');
const { discover } = require('../src/services/discovery-description.lab');
const directory = path.resolve(__dirname, '../../outputs/search-sample-v2');
const corpus = require(path.join(directory, 'active-vectors.json'));
const target = process.argv[3] || 'alma';
const titles = { alma: 'Iglesia Bíblica Alma', senderos: 'Iglesia Evangélica Senderos de Gracia' };
if (!Object.hasOwn(titles, target)) throw Error('Iglesia de evaluación desconocida');
const cases = fs
  .readFileSync(path.join(__dirname, 'fixtures/' + target + '-public-search.txt'), 'utf8')
  .trim()
  .split(/\r?\n/);
async function main() {
  const stage = process.argv[2];
  if (!['antes', 'despues'].includes(stage)) throw Error('Indica antes o despues');
  require('dns').setServers(['1.1.1.1']);
  const uri = require('dotenv').parse(
    fs.readFileSync(path.resolve(__dirname, '../.env')),
  ).MONGO_URI;
  const id = corpus.items.find((x) => x.title === titles[target]).churchId;
  const config = require('../src/services/semantic/config').config({
    SEMANTIC_SEARCH_ENABLED: 'true',
    SEMANTIC_MODEL_DIGEST: corpus.model.digest,
    SEMANTIC_OLLAMA_URL: 'http://127.0.0.1:11436',
    SEMANTIC_TIMEOUT_MS: '60000',
  });
  const repository = repo.localRepository({
    identity: config.identity,
    readChurches: target === 'alma' ? () => repo.mongoReader(uri)([id]) : repo.mongoReader(uri),
  });
  const snapshot = await repository.load({
    namespace: require('../src/services/semantic/contracts').namespace(config.identity),
  });
  if (target === 'alma') snapshot.items = snapshot.items.filter((x) => x.churchId === id);
  const search = require('../src/services/semantic/search').createSearch({
    config,
    repository: { load: async () => snapshot },
    provider: require('../src/services/semantic/ollama').ollama({
      identity: config.identity,
      baseUrl: config.baseUrl,
    }),
  });
  const rows = [];
  for (const line of cases) {
    const [expected, query] = line.split('|');
    const r = await discover(query, search, AbortSignal.timeout(65000));
    const match = r.data.find((x) => x.churchId === id);
    rows.push({
      query,
      expected,
      status: r.status,
      pass:
        !!match &&
        match.explanation.toLocaleLowerCase('es').includes(expected.toLocaleLowerCase('es')),
      explanation: match?.explanation,
      code: r.diagnostic.code,
    });
  }
  fs.writeFileSync(
    path.join(directory, target + '-' + stage + '.json'),
    JSON.stringify(rows, null, 2) + '\n',
  );
  console.log(
    rows.filter((x) => !x.pass),
    rows.filter((x) => x.pass).length + '/' + rows.length,
  );
}
main().catch((e) => {
  console.error(e.code || e.name);
  process.exitCode = 1;
});
