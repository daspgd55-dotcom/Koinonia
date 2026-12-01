const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  backend = createRequire(path.resolve(__dirname, '../../Backend/package.json')),
  { chromium } = backend('playwright');
let vite, browser;
async function main() {
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    server: { host: '127.0.0.1', port: 0 },
  });
  await vite.listen();
  const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let read = false,
    filtered = false;
  await page.route('**/api/notifications*', (r) => {
    filtered = new URL(r.request().url()).searchParams.get('unreadOnly') === 'true';
    return r.fulfill({
      json: {
        data: read
          ? []
          : [
              {
                _id: 'test',
                source: 'event',
                eventId: 'event-test',
                churchName: 'Iglesia de prueba',
                text: 'Cambio de horario',
                read: false,
              },
            ],
        unread: read ? 0 : 1,
      },
    });
  });
  await page.route('**/api/notifications/test/read', (r) => {
    read = true;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route('**/feedback-test', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/styles.css"></head><body><div id="root"></div><script type="module">
import '/test/action-feedback.fixture.jsx';</script></body></html>`,
    }),
  );
  await page.goto(url + '/feedback-test');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.name === 'name');
  assert.equal(await page.locator('details').getAttribute('open'), '');
  await page.getByLabel('Nombre').fill('Ejemplo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.locator('.action-feedback').waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector('.action-feedback').getBoundingClientRect().bottom <= innerHeight + 1,
  );
  await page.getByRole('button', { name: 'Notificaciones', exact: true }).click();
  await page.getByText('Cambio de horario', { exact: true }).waitFor();
  assert.equal(filtered, true);
  await page.getByRole('link').filter({ hasText: 'Cambio de horario' }).click();
  assert.equal(read, true);
  await page.waitForURL(/#\/evento\/event-test$/);
  await page.getByRole('button', { name: 'Notificaciones', exact: true }).click();
  await page.getByText('No tienes notificaciones pendientes.', { exact: true }).waitFor();
  assert.equal(await page.getByText('Cambio de horario', { exact: true }).count(), 0);
  assert.ok(await page.getByRole('link', { name: 'Ver todas las notificaciones →' }).isVisible());
  assert.deepEqual(errors, []);
  console.log(
    'Feedback móvil, campo inválido plegado, campana pendiente, lectura y acceso al historial: OK',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    if (vite) await vite.close();
  });
