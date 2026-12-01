// QA sin MongoDB ni Ollama. La interfaz identifica explícitamente la simulación.
const { identity, churches, sample } = require('../test/semantic-v2-fixture.cjs'),
  { namespace } = require('../src/services/semantic/contracts'),
  { createSearch } = require('../src/services/semantic/search'),
  { createApp } = require('./serve-search-lab-v2.cjs'),
  { createRag } = require('../src/services/semantic/llm-rag.lab');
if (process.env.NODE_ENV === 'production') throw Error('LOCAL_ONLY');
const search = createSearch({
  config: { enabled: true, identity, timeoutMs: 5000, concurrency: 1 },
  repository: {
    load: async () => ({
      namespace: namespace(identity),
      churches,
      items: sample.items,
      provenance: { systemVersion: 'simulated-rag', planHash: sample.planHash },
    }),
  },
  provider: { identity, embed: async () => ({ identity, vectors: [sample.items[0].embedding] }) },
});
const rag = createRag({
  settings: { enabled: true },
  client: {
    async generate(task, data) {
      await new Promise((r) => setTimeout(r, 150));
      return {
        value:
          task === 'interpret'
            ? {
                clauses: data.clauses.map((c) => ({
                  id: c.id,
                  kind: 'requirement',
                  normalized: 'Busco una iglesia en Ñuñoa',
                })),
              }
            : {
                selections: Object.fromEntries(
                  data.churches.map((c) => [
                    c.churchId,
                    c.choices.length ? { evidenceId: c.choices[0].evidenceId } : null,
                  ]),
                ),
              },
        provenance: { version: 'simulated-rag', model: 'fixture' },
        metrics: { elapsedMs: 150 },
      };
    },
  },
});
createApp({ port: 4603, enabled: true, simulated: true, search, rag }).listen(
  4603,
  '127.0.0.1',
  () => console.log('QA RAG simulado: http://127.0.0.1:4603'),
);
