// Una instancia por vista; una respuesta reemplazada nunca debe actualizar las tarjetas.
export function createDescriptionClient(fetchImpl = fetch) {
  let current;
  function cancel() {
    current?.abort();
    current = undefined;
  }
  async function search(query) {
    cancel();
    const request = new AbortController();
    current = request;
    try {
      const response = await fetchImpl('/local/discovery-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: request.signal,
      });
      const body = await response.json();
      if (current !== request) return { status: 'superseded', data: [] };
      if (
        !['results', 'empty', 'reformulate', 'unavailable'].includes(body.status) ||
        !Array.isArray(body.data) ||
        (!response.ok && body.status !== 'unavailable' && body.status !== 'reformulate')
      )
        return { status: 'unavailable', data: [] };
      return body;
    } catch {
      return { status: current === request ? 'unavailable' : 'superseded', data: [] };
    } finally {
      if (current === request) current = undefined;
    }
  }
  return { search, cancel };
}
