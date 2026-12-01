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
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  let mode = 'normal',
    releases = [];
  const data = Array.from({ length: 8 }, (_, i) => ({
    _id: 'church' + i,
    identification: {
      name: 'Comunidad de encuentro y esperanza para las familias de Santiago ' + i,
      description: 'Descripción de prueba',
    },
    location: { commune: 'Providencia' },
    metadata: { dataStatus: 'published' },
    media:
      i === 0
        ? [{ url: 'https://images.example.test/circle.svg', type: 'image', frame: 'circle' }]
        : [],
  }));
  await page.route('https://images.example.test/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="teal"/></svg>',
    }),
  );
  await page.route('**/api/**', async (r) => {
    if (mode === 'loading') await new Promise((resolve) => releases.push(resolve));
    if (mode === 'error')
      return r.fulfill({ status: 503, json: { error: { message: 'Error simulado' } } });
    if (/\/churches\/church\d+$/.test(r.request().url()))
      return r.fulfill({ json: { data: data[0] } });
    return r.fulfill({
      json: {
        data: mode === 'empty' || !r.request().url().includes('/churches/search?') ? [] : data,
        pagination: { total: mode === 'empty' ? 0 : 8, pages: 1 },
      },
    });
  });
  await page.route('**/discovery-layout-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/discovery-layout.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/discovery-layout-test';
  await page.goto(url + '#/explorar');
  await page.locator('.church-card').first().waitFor();
  assert.equal(
    await page
      .locator('.church-grid')
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length),
    2,
  );
  await page.locator('.filter-panel>summary').focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Comuna', { exact: true }).fill('Providencia');
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await page.getByRole('button', { name: 'Quitar filtro Comuna: Providencia' }).waitFor();
  await page.locator('.church-card').nth(4).getByRole('link').scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await page.locator('.church-card').nth(4).getByRole('link').click();
  await page.getByRole('heading', { name: data[0].identification.name, exact: true }).waitFor();
  await page.evaluate(() => (location.hash = '/explorar'));
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 5, y, { timeout: 3000 });
  assert.equal(await page.getByLabel('Comuna', { exact: true }).inputValue(), 'Providencia');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page
      .locator('.church-grid')
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length),
    1,
  );
  await page.evaluate(() => (location.hash = '/descubrir'));
  await page.locator('.discovery-card').waitFor();
  await page.locator('.discovery-photo img').evaluate((e) => e.decode());
  const rect = await page.locator('.discovery-photo img').boundingBox();
  assert.ok(Math.abs(rect.width - rect.height) < 2, 'circle remains circular');
  assert.equal(await page.locator('.description-search-examples').evaluate((e) => e.open), false);
  await page.locator('.description-search-examples>summary').focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.getByLabel('Describe la comunidad que buscas').isVisible());
  assert.ok(await page.getByLabel('Describe la comunidad que buscas').isDisabled());
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Ver otra →', exact: true }).click();
  assert.ok(await page.locator('.discovery-illustration').isVisible());
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  for (const route of ['/explorar', '/descubrir'])
    for (const state of ['empty', 'error', 'loading']) {
      mode = state;
      await page.goto(url + '?state=' + state + '#' + route);
      if (state === 'empty')
        await page
          .locator(route === '/explorar' ? '.empty-results h3' : '.empty-results h2')
          .waitFor();
      if (state === 'error')
        await page
          .getByRole('button', {
            name: route === '/explorar' ? 'Reintentar búsqueda' : 'Reintentar recomendaciones',
          })
          .waitFor();
      if (state === 'loading') {
        await page
          .getByText(
            route === '/explorar' ? 'Consultando comunidades…' : 'Preparando comunidades…',
            { exact: true },
          )
          .waitFor();
        mode = 'normal';
        releases.splice(0).forEach((resolve) => resolve());
        await page
          .locator(route === '/explorar' ? '.church-card' : '.discovery-card')
          .first()
          .waitFor();
      }
    }
  console.log(
    'DISCOVERY LAYOUT OK: two/one columns, filters, exact return scroll, circular frame, absent image, long titles, keyboard examples, empty/error/loading.',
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
