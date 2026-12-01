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
    envDir: false,
    server: { host: '127.0.0.1', port: 0 },
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let fail = false;
  await page.route('**/api/**', (r) =>
    r.fulfill({
      status: fail ? 503 : 200,
      json: fail
        ? { error: { message: 'Fallo simulado' } }
        : { data: [], hasMore: false, unread: 0, pagination: { total: 0, pages: 0 } },
    }),
  );
  await page.route('**/personal-pages-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/personal-pages.jsx"></script></body></html>',
    }),
  );
  const base = 'http://127.0.0.1:' + vite.httpServer.address().port + '/personal-pages-test';
  for (const kind of ['friends', 'saved', 'visits', 'notifications', 'events']) {
    await page.goto(base + '?kind=' + kind);
    await page.locator('.personal-empty h2').waitFor();
    assert.equal(await page.locator('.pagination').count(), 0);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    if (kind === 'friends') {
      await page.getByRole('button', { name: 'Buscar un amigo', exact: true }).click();
      assert.ok(
        await page
          .getByLabel('Buscar por nombre de usuario')
          .evaluate((e) => e === document.activeElement),
      );
      await page.locator('.friends-secondary summary').focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Bloqueados', exact: true }).click();
      await page
        .getByRole('heading', { name: 'No tienes usuarios bloqueados', exact: true })
        .waitFor();
    }
    fail = true;
    await page.reload();
    await page.getByRole('alert').first().waitFor();
    assert.equal(await page.locator('.personal-empty').count(), 0);
    fail = false;
  }
  console.log(
    'PERSONAL PAGES OK: five specific empty states, no redundant pagination, secondary friendship tools, keyboard, error states, 320/390/1440 widths.',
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
