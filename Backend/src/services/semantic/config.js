// Configuración del servidor; no se lee de body, cabeceras ni VITE. No se conecta al arranque público.
const { identity, fail } = require('./contracts');
function config(env = process.env) {
  const enabled = env.SEMANTIC_SEARCH_ENABLED ?? 'false';
  if (!['true', 'false'].includes(enabled)) fail('INVALID_CONFIG');
  const timeoutMs = Number(env.SEMANTIC_TIMEOUT_MS || 10000),
    concurrency = Number(env.SEMANTIC_CONCURRENCY || 1);
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 100 ||
    timeoutMs > 240000 ||
    !Number.isInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 8
  )
    fail('INVALID_CONFIG');
  if (enabled === 'false') return Object.freeze({ enabled: false, timeoutMs, concurrency });
  const provider = env.SEMANTIC_PROVIDER || 'ollama';
  if (provider !== 'ollama') fail('PROVIDER_NOT_IMPLEMENTED');
  const baseUrl = env.SEMANTIC_OLLAMA_URL || 'http://127.0.0.1:11435';
  require('../local-embeddings.lab').endpoint(baseUrl);
  return Object.freeze({
    enabled: true,
    timeoutMs,
    concurrency,
    baseUrl,
    identity: identity({
      provider,
      model: 'embeddinggemma:latest',
      revision: env.SEMANTIC_MODEL_DIGEST,
      dimensions: 768,
      formatVersion: 'embeddinggemma-retrieval-v1',
      documentVersion: 'church-public-text-v1',
    }),
  });
}
module.exports = { config };
