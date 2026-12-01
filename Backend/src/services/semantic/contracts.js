const { createHash } = require('node:crypto');
class SemanticError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const fail = (code) => {
  throw new SemanticError(code);
};
function identity(value) {
  const keys = ['provider', 'model', 'revision', 'formatVersion', 'documentVersion'];
  if (
    !value ||
    keys.some((k) => typeof value[k] !== 'string' || !value[k].trim() || value[k].length > 200) ||
    !Number.isInteger(value.dimensions) ||
    value.dimensions < 1 ||
    value.dimensions > 8192
  )
    fail('INVALID_IDENTITY');
  return Object.freeze(Object.fromEntries([...keys, 'dimensions'].map((k) => [k, value[k]])));
}
const hash = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
const namespace = (value) => 'semantic-v1:' + hash(identity(value));
function vectors(rows, count, dimensions) {
  if (!Array.isArray(rows) || rows.length !== count) fail('INVALID_RESPONSE');
  return rows.map((row) => {
    if (
      !Array.isArray(row) ||
      row.length !== dimensions ||
      row.some((v) => typeof v !== 'number' || !Number.isFinite(v))
    )
      fail('INVALID_RESPONSE');
    const norm = Math.hypot(...row);
    if (!Number.isFinite(norm) || norm < 1e-12) fail('INVALID_RESPONSE');
    return row.map((v) => v / norm);
  });
}
// Rechazo inmediato sin cola. Un trabajo que ignore abort sigue ocupando su plaza hasta terminar.
function limiter({ timeoutMs = 10000, concurrency = 1 } = {}) {
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 240000 ||
    !Number.isInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 8
  )
    fail('INVALID_LIMITS');
  let active = 0;
  return async function run(work, signal) {
    if (signal?.aborted) fail('CANCELLED');
    if (active >= concurrency) fail('BUSY');
    active++;
    const controller = new AbortController();
    let timer, onAbort;
    const cancelled = new Promise((_, reject) => {
      onAbort = () => {
        controller.abort();
        reject(new SemanticError('CANCELLED'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(() => {
        controller.abort();
        reject(new SemanticError('TIMEOUT'));
      }, timeoutMs);
    });
    const task = Promise.resolve()
      .then(() => work(controller.signal))
      .finally(() => active--);
    try {
      return await Promise.race([task, cancelled]);
    } catch (e) {
      throw e instanceof SemanticError ? e : new SemanticError('UNAVAILABLE');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  };
}
module.exports = { SemanticError, fail, identity, hash, namespace, vectors, limiter };
