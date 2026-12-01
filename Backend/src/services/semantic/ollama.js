const { fail, identity } = require('./contracts'),
  local = require('../local-embeddings.lab');
function ollama({ baseUrl = 'http://127.0.0.1:11435', identity: spec, fetchImpl = fetch }) {
  local.endpoint(baseUrl);
  const id = identity(spec);
  if (
    id.provider !== 'ollama' ||
    id.model !== local.MODEL ||
    id.dimensions !== local.DIMENSIONS ||
    id.formatVersion !== local.FORMAT_VERSION
  )
    fail('INVALID_IDENTITY');
  async function request(route, body, signal) {
    const response = await fetchImpl(new URL(route, baseUrl), {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      await response.body?.cancel();
      fail(response.status === 429 ? 'RATE_LIMITED' : 'UNAVAILABLE');
    }
    const parts = [];
    let length = 0;
    for await (const part of response.body) {
      length += part.length;
      if (length > 2 * 1024 * 1024) fail('RESPONSE_TOO_LARGE');
      parts.push(part);
    }
    try {
      return JSON.parse(Buffer.concat(parts).toString('utf8'));
    } catch {
      fail('INVALID_RESPONSE');
    }
  }
  async function check(signal) {
    const data = await request('/api/tags', null, signal);
    if (data.models?.find((m) => m.name === id.model)?.digest !== id.revision)
      fail('MODEL_MISMATCH');
  }
  return Object.freeze({
    identity: id,
    async embed({ items, kind, signal }) {
      if (
        !Array.isArray(items) ||
        !items.length ||
        items.length > 32 ||
        !['query', 'document'].includes(kind)
      )
        fail('INVALID_INPUT');
      await check(signal);
      const vectors = [];
      for (let i = 0; i < items.length; i += 4) {
        const batch = items.slice(i, i + 4),
          data = await request(
            '/api/embed',
            {
              model: id.model,
              input: batch.map((d) => local.inputText(d, kind)),
              truncate: false,
              options: { num_gpu: 0 },
            },
            signal,
          );
        if (
          !['embeddinggemma', id.model].includes(data.model) ||
          !Array.isArray(data.embeddings) ||
          data.embeddings.length !== batch.length
        )
          fail('INVALID_RESPONSE');
        vectors.push(...data.embeddings);
      }
      await check(signal);
      return { identity: id, vectors };
    },
  });
}
module.exports = { ollama };
