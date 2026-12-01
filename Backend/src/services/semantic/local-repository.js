const fs = require('node:fs/promises'),
  path = require('node:path'),
  { namespace, hash, vectors, fail } = require('./contracts'),
  { inputText } = require('../local-embeddings.lab');
const database = 'koinonia_synthetic_test_v2_local',
  root = path.resolve(__dirname, '../../../..');
async function versions() {
  const result = {};
  for (const f of [
    'church-embedding-document.lab.js',
    'church.service.js',
    'local-embeddings.lab.js',
  ])
    result[f] = hash(await fs.readFile(path.join(__dirname, '..', f), 'utf8'));
  result.selection = hash(
    await fs.readFile(path.join(root, 'Backend/scripts/prepare-church-selection.lab.cjs'), 'utf8'),
  );
  result.pipeline = hash(
    await fs.readFile(path.join(root, 'Backend/scripts/prepare-search-sample-v2.cjs'), 'utf8'),
  );
  return result;
}
function validateSample(sample, expected, code) {
  if (
    sample.schema !== 'local-sample-v2' ||
    sample.database !== database ||
    !/^[a-f0-9]{64}$/.test(sample.planHash || '')
  )
    fail('INVALID_CORPUS');
  const model = sample.model || {},
    id = {
      provider: 'ollama',
      model: model.model,
      revision: model.digest,
      dimensions: model.dimensions,
      formatVersion: model.formatVersion,
      documentVersion: 'church-public-text-v1',
    };
  if (namespace(id) !== namespace(expected)) fail('MODEL_MISMATCH');
  for (const [file, digest] of Object.entries(code))
    if (sample.versions?.[file] !== digest) fail('CORPUS_VERSION_MISMATCH');
  if (!Array.isArray(sample.items) || !sample.items.length || sample.items.length > 10000)
    fail('INVALID_CORPUS');
  const seen = new Set();
  for (const d of sample.items) {
    if (
      !/^[a-f0-9]{24}$/.test(d.churchId) ||
      d._id !== d.churchId + ':' + d.source?.field + ':' + d.source?.part ||
      seen.has(d._id) ||
      d.documentVersion !== id.documentVersion ||
      hash(d.text) !== d.textHash ||
      hash(inputText(d, 'document')) !== d.inputHash
    )
      fail('INVALID_CORPUS');
    vectors([d.embedding], 1, id.dimensions);
    seen.add(d._id);
  }
  return id;
}
function authorize(uri) {
  if (
    typeof uri !== 'string' ||
    !/^mongodb(?:\+srv)?:\/\//.test(uri) ||
    decodeURIComponent(
      uri
        .slice(uri.indexOf('://') + 3)
        .split('/')
        .slice(1)
        .join('/')
        .split('?')[0],
    ) !== database
  )
    fail('DATABASE_NOT_AUTHORIZED');
}
function mongoReader(uri) {
  authorize(uri);
  return async (ids, signal) => {
    const { MongoClient, ObjectId } = require('mongoose').mongo,
      client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 10000,
      });
    try {
      signal?.throwIfAborted();
      await client.connect();
      signal?.throwIfAborted();
      const db = client.db(database);
      const churches = await db
        .collection('churches')
        .find(
          { _id: { $in: ids.map((id) => new ObjectId(id)) } },
          {
            signal,
            projection: {
              _id: 1,
              active: 1,
              mergedInto: 1,
              metadata: 1,
              'importInfo.batchId': 1,
              privateFields: 1,
              media: 1,
              meetingTypes: 1,
              meetings: 1,
              identification: 1,
              christianIdentity: 1,
              doctrine: 1,
              community: 1,
              'location.commune': 1,
              'location.city': 1,
              'location.region': 1,
              'location.parkingAvailability': 1,
              'location.parking': 1,
              'location.accessibilityDetails': 1,
              updatedAt: 1,
            },
          },
        )
        .maxTimeMS(8000)
        .toArray();
      const published = await db
        .collection('linkedcommunities')
        .find(
          { churchId: { $in: churches.map((c) => c._id) }, status: 'published' },
          { signal, projection: { churchId: 1, name: 1 } },
        )
        .maxTimeMS(8000)
        .toArray();
      const names = new Map(churches.map((c) => [String(c._id), []]));
      for (const row of published) names.get(String(row.churchId)).push(row.name);
      return churches.map((c) => ({ ...c, linkedCommunityNames: names.get(String(c._id)) }));
    } finally {
      await client.close();
    }
  };
}
function localRepository({
  identity,
  readChurches,
  file = path.join(root, 'outputs/search-sample-v2/active-vectors.json'),
  readFile = fs.readFile,
  codeVersions = versions,
}) {
  return {
    async load({ namespace: key, signal }) {
      if (key !== namespace(identity)) fail('CORPUS_MISMATCH');
      let raw;
      try {
        raw = await readFile(file, { encoding: 'utf8', signal });
      } catch (e) {
        if (e.code === 'ENOENT') fail('CORPUS_NOT_GENERATED');
        throw e;
      }
      if (Buffer.byteLength(raw) > 128 * 1024 * 1024) fail('INVALID_CORPUS');
      const sample = JSON.parse(raw);
      validateSample(sample, identity, await codeVersions());
      const churches = await readChurches(
        [...new Set(sample.items.map((d) => d.churchId))],
        signal,
      );
      return {
        namespace: key,
        churches,
        items: sample.items,
        provenance: {
          sampleHash: hash(raw),
          planHash: sample.planHash,
          model: sample.model,
          versions: sample.versions,
          checkedAt: new Date().toISOString(),
        },
      };
    },
  };
}
module.exports = { database, versions, validateSample, authorize, mongoReader, localRepository };
