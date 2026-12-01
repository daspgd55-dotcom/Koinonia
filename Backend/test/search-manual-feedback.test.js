const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  request = require('supertest'),
  feedback = require('../scripts/search-lab-ui/feedback'),
  { exportSchema } = require('../scripts/search-diagnostics.cjs'),
  { createApp } = require('../scripts/serve-search-lab-v2.cjs');
test('snapshot conserva original, historial, corrección final, versiones y RAG sin referencias mutables', () => {
  const row = {
    schemaVersion: 1,
    key: 'manual-test',
    query: 'Consulta original',
    mode: 'interest',
    kind: 'interpretation',
    group: 'interpretation',
    displayGroup: 'interpretation',
    rating: 'insufficient',
    comment: 'Interpretación: bien; resultado: insuficiente; explicación: clara; falta horario.',
    updatedAt: '2026-11-29',
    initialReview: { requirementsText: 'original', interestText: '' },
    reviewHistory: [
      {
        at: '2026-11-29',
        review: { requirementsText: 'Busco una iglesia en Macul', interestText: 'ayuda' },
      },
    ],
    intent: {
      query: 'Consulta original',
      requirements: { criteria: [], unresolved: [] },
      interests: [{ text: 'ayuda' }],
      needsClarification: false,
      review: { requirementsText: 'Busco una iglesia en Macul', interestText: 'ayuda' },
    },
    provenance: {
      systemVersions: { files: { 'service.js': 'hash' } },
      model: { digest: 'embedding-digest' },
    },
    llmInterpretation: {
      acceptedByUser: true,
      provenance: { digest: 'llm-digest', promptHash: 'prompt' },
    },
    rag: {
      status: 'available',
      provenance: { version: 'rag-v4' },
      explanations: [{ references: [{ id: 'ref', quote: 'Ayuda social' }] }],
    },
    result: null,
  };
  const snapshot = feedback.capture(row);
  row.query = 'Otra consulta';
  row.intent.review.interestText = 'cambiado';
  row.reviewHistory[0].review.requirementsText = 'modificado';
  row.provenance.systemVersions.files['service.js'] = 'otro';
  const parsed = feedback.parse(feedback.serialize([snapshot]));
  assert.deepEqual(parsed, [snapshot]);
  const diagnostic = exportSchema.parse(JSON.parse(feedback.serialize([snapshot]))).records[0];
  assert.equal(diagnostic.originalQuery, 'Consulta original');
  assert.equal(diagnostic.corrections.final.interestText, 'ayuda');
  assert.equal(
    diagnostic.corrections.validated[0].review.requirementsText,
    'Busco una iglesia en Macul',
  );
  assert.equal(diagnostic.provenance.systemVersions.files['service.js'], 'hash');
  assert.deepEqual(diagnostic.rag, snapshot.rag);
  assert.deepEqual(diagnostic.llmInterpretation, snapshot.llmInterpretation);
  assert.equal(feedback.merge(new Map([[snapshot.key, snapshot]]), parsed).skipped, 1);
});
test('API de consulta conserva original y revisión y añade versión incluso sin explicación LLM', async () => {
  const systemVersions = { schema: 'fixture', files: { 'service.js': 'test-hash' } },
    app = createApp({
      systemVersions,
      search: async (review) => ({
        status: 'available',
        intent: require('../src/services/search-intent.lab').buildIntent(review),
        accepted: [],
        held: [],
      }),
    });
  const r = await request(app)
    .post('/query')
    .set('Host', '127.0.0.1:4601')
    .set('Origin', 'http://127.0.0.1:4601')
    .send({
      query: 'original',
      review: { requirementsText: 'Busco una iglesia en Macul', interestText: '' },
    });
  assert.equal(r.status, 200);
  assert.equal(r.body.intent.query, 'original');
  assert.equal(r.body.intent.review.requirementsText, 'Busco una iglesia en Macul');
  assert.deepEqual(r.body.provenance.systemVersions, systemVersions);
});
