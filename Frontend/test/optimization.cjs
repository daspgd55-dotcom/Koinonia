const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module');
const backend = createRequire(path.resolve(__dirname, '../../Backend/package.json')),
  { chromium } = backend('playwright');
let vite, browser;
(async () => {
  try {
    const { createServer } = await import('vite');
    vite = await createServer({
      root: path.resolve(__dirname, '..'),
      configFile: false,
      server: { host: '127.0.0.1', port: 0 },
    });
    await vite.listen();
    const url = 'http://127.0.0.1:' + vite.httpServer.address().port;
    browser = await chromium.launch({
      headless: true,
      ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
    });
    const page = await browser.newPage();
    await page.route('**/perf-fixture', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><body>Isolated performance test</body></html>',
      }),
    );
    await page.goto(url + '/perf-fixture');
    const result = await page.evaluate(async () => {
      const { api } = await import('/src/api.js'),
        { getRequestCount } = await import('/src/requestActivity.js'),
        { imageUrl, imageProps } = await import('/src/imageDelivery.js');
      const original = window.fetch,
        calls = [];
      window.fetch = (url, options) =>
        new Promise((resolve, reject) => {
          calls.push({ url, options });
          const timer = setTimeout(
            () =>
              resolve(
                new Response(JSON.stringify({ data: { value: calls.length } }), {
                  headers: { 'Content-Type': 'application/json' },
                }),
              ),
            25,
          );
          options.signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      try {
        const [a, b] = await Promise.all([
          api('/same', { token: 'test-a' }),
          api('/same', { token: 'test-a' }),
        ]);
        const dedup = calls.length;
        a.data.value = 999;
        const independent = b.data.value !== 999;
        await api('/same', { token: 'test-a' });
        const noRetention = calls.length;
        await Promise.all([
          api('/account', { token: 'test-a' }),
          api('/account', { token: 'test-b' }),
        ]);
        const isolated = calls.length;
        const first = api('/write-race');
        await api('/write-race', { method: 'POST', body: {} });
        await api('/write-race');
        await first;
        const afterWrite = calls.length;
        const controller = new AbortController(),
          cancelled = api('/cancel', { signal: controller.signal }).then(
            () => false,
            (e) => e.name === 'AbortError',
          );
        controller.abort();
        const aborted = await cancelled;
        const cloud = 'https://res.cloudinary.com/demo/image/upload/v123/koinonia/test.webp';
        return {
          dedup,
          independent,
          noRetention,
          isolated,
          afterWrite,
          aborted,
          pending: getRequestCount(),
          small: imageUrl(cloud, 160),
          external: imageUrl('https://example.test/x.jpg', 160),
          signed: imageUrl(
            'https://res.cloudinary.com/demo/image/upload/s--signed--/v123/test.webp',
            160,
          ),
          responsive: imageProps(cloud).srcSet,
        };
      } finally {
        window.fetch = original;
      }
    });
    assert.equal(result.dedup, 1);
    assert.ok(result.independent);
    assert.equal(result.noRetention, 2);
    assert.equal(result.isolated, 4);
    assert.equal(result.afterWrite, 7);
    assert.ok(result.aborted);
    assert.equal(result.pending, 0);
    assert.ok(result.small.includes('c_limit,w_160'));
    assert.equal(result.external, 'https://example.test/x.jpg');
    assert.ok(result.signed.includes('s--signed--'));
    assert.ok(result.responsive.includes('320w'));
    console.log(
      'PERF CLIENT OK: concurrent dedup, identity isolation, write invalidation, no response retention, cancellation, loader cleanup and responsive image URLs.',
    );
  } finally {
    await browser?.close();
    await vite?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
