const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module');
const { chromium } = createRequire(path.resolve(__dirname, '../../Backend/package.json'))(
  'playwright',
);
let vite, browser;
async function main() {
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    server: { host: '127.0.0.1', port: 0 },
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let mode = 'data';
  await page.route('**/api/**', (r) =>
    r.fulfill({
      status: mode === 'error' ? 503 : 200,
      json:
        mode === 'error'
          ? { error: { message: 'Prueba' } }
          : {
              data:
                mode === 'empty'
                  ? []
                  : r.request().url().includes('/events')
                    ? [
                        {
                          _id: 'event1',
                          title: 'Encuentro publicado de prueba',
                          startsAt: '2026-11-20T13:00:00Z',
                          organizer: { name: 'Iglesia de prueba' },
                          location: { commune: 'Santiago' },
                        },
                      ]
                    : [
                        {
                          _id: 'church1',
                          identification: {
                            name: 'Una iglesia con un nombre muy largo para comprobar el ajuste de texto en pantallas pequeñas',
                          },
                          location: { commune: 'Santiago' },
                        },
                      ],
            },
    }),
  );
  await page.route('**/home-layout-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/home-layout.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/home-layout-test';
  await page.goto(url);
  await page.locator('.home-content-card').nth(1).waitFor();
  assert.equal(await page.locator('.landing-actions .primary').getAttribute('href'), '#/explorar');
  assert.equal(await page.locator('.home-content-card').count(), 2);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  await page.locator('.landing-actions a').first().focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'), '#/eventos');
  mode = 'empty';
  await page.reload();
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.home-sample').count(), 0);
  mode = 'error';
  await page.reload();
  await page.getByText('No pudimos cargar las iglesias.', { exact: false }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Reintentar', exact: true }).count(), 2);
  mode = 'data';
  await page.getByRole('button', { name: 'Reintentar', exact: true }).first().click();
  await page.locator('.home-content-card').waitFor();
  await page.goto(url + '?admin');
  await page.getByRole('link', { name: 'Administrar comunidades', exact: true }).waitFor();
  await page.screenshot({
    path: path.resolve(__dirname, '../.cache/journey/home-refined.png'),
    fullPage: true,
  });
  console.log(
    'HOME OK: public samples, empty/errors/retry, real routes, representative access, keyboard, widths 320/390/1440.',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    await vite?.close();
  });
