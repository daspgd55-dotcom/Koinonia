const test = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path');
const script = fs.readFileSync(path.join(__dirname, '../scripts/search-lab-ui/lab.js'), 'utf8');
for (const scenario of ['edit', 'consecutive', 'unchanged']) {
  test('respuesta opcional del modelo: ' + scenario, async () => {
    let resolve;
    const calls = [],
      panel = {
        replaceChildren() {},
        append(element) {
          this.last = element;
        },
      };
    const ctx = {
      sourcePanel: panel,
      node: () => ({ isConnected: true }),
      reviewRevision: 1,
      reviewQuery: 'A',
      busy: false,
      AbortSignal,
      fetch: () =>
        new Promise((r) => {
          resolve = r;
        }),
      showLlmProposal: (p) => calls.push(p),
      showError: assert.fail,
    };
    vm.runInNewContext(
      script.slice(
        script.indexOf('function showRules('),
        script.indexOf('function showLlmProposal('),
      ),
      ctx,
    );
    ctx.showRules({ modelAvailable: true }, 'A');
    const request = panel.last.onclick();
    if (scenario === 'edit') ctx.reviewRevision++;
    if (scenario === 'consecutive') {
      ctx.reviewRevision++;
      ctx.reviewQuery = 'B';
      panel.last.isConnected = false;
      ctx.showRules({ modelAvailable: true }, 'B');
    }
    resolve({ ok: true, json: async () => ({ llm: 'A' }) });
    await request;
    assert.deepEqual(calls, scenario === 'unchanged' ? ['A'] : []);
  });
}
