const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  { mkdir } = require('node:fs/promises');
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
  const page = await browser.newPage();
  await page.route('**/api/**', (r) => r.fulfill({ json: { data: [], unread: 0 } }));
  await page.route('**/navigation-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/navigation.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/navigation-test';
  for (const role of ['guest', 'user', 'representative', 'admin']) {
    await page.goto(url + '?role=' + role);
    await page.locator('.primary-navigation').waitFor();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        role + ' overflow ' + width,
      );
      for (const name of ['Buscar iglesias', 'Para ti', 'Eventos']) {
        const a = page.getByRole('link', { name, exact: true });
        assert.ok(await a.isVisible());
        assert.ok((await a.boundingBox()).height >= 44);
      }
      if (width <= 800) {
        assert.ok((await page.locator('.site-navigation').boundingBox()).height <= 110);
        await page.getByRole('button', { name: /Menú/ }).click();
        assert.equal(
          await page.getByRole('link', { name: 'Administración', exact: true }).count(),
          ['admin', 'representative'].includes(role) ? 1 : 0,
        );
        await page.keyboard.press('Escape');
        assert.equal(
          await page.getByRole('button', { name: /Menú/ }).getAttribute('aria-expanded'),
          'false',
        );
      }
    }
    if (role !== 'guest') {
      await page.setViewportSize({ width: 390, height: 844 });
      const toggle = page.getByRole('button', { name: 'Mi perfil', exact: true });
      await toggle.focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(
        () => document.activeElement.textContent === 'Configurar perfil',
        null,
        { timeout: 5000 },
      );
      assert.ok(await page.getByRole('link', { name: 'Guardadas', exact: true }).isVisible());
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.ok(await toggle.evaluate((el) => el === document.activeElement));
      await toggle.press('Enter');
      await page.getByRole('link', { name: 'Guardadas', exact: true }).click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    }
  }
  await page.evaluate(() => window.auditRoute('/iglesia/example'));
  assert.equal(
    await page
      .getByRole('link', { name: 'Buscar iglesias', exact: true })
      .getAttribute('aria-current'),
    'page',
  );
  await page.evaluate(() => window.auditRoute('/evento/example'));
  assert.equal(
    await page.getByRole('link', { name: 'Eventos', exact: true }).getAttribute('aria-current'),
    'page',
  );
  await mkdir(path.join(__dirname, '../.cache/journey'), { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(__dirname, '../.cache/journey/navigation-mobile.png') });
  console.log(
    'NAVIGATION OK: four roles, five widths, primary links, menu, keyboard, Escape, saved and detail routes.',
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
