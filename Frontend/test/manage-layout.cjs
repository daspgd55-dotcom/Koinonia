const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  fs = require('node:fs/promises');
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
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let mode = 'normal',
    release;
  const church = {
    _id: 'test-church',
    identification: {
      name: 'Comunidad cristiana de encuentro, esperanza y servicio a las familias de Santiago',
      description: '',
    },
    active: true,
    metadata: { version: 1, dataStatus: 'draft' },
    location: {
      commune: 'Providencia',
      coordinates: { type: 'Point', coordinates: [-70.6, -33.4] },
    },
    verification: { authorized: false },
    representatives: [],
    media: [],
  };
  const checklist = {
    percent: 20,
    ready: false,
    missing: [{ key: 'description' }],
    sections: [
      {
        title: 'Identificación',
        completed: 1,
        total: 2,
        items: [
          { key: 'name', label: 'Nombre', complete: true },
          { key: 'description', label: 'Descripción', complete: false },
        ],
      },
    ],
  };
  await page.route('**/api/**', async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/churches/manage') {
      if (mode === 'loading') await new Promise((resolve) => (release = resolve));
      if (mode === 'error')
        return r.fulfill({ status: 503, json: { error: { message: 'Error de prueba' } } });
      return r.fulfill({
        json: {
          data: mode === 'empty' ? [] : [church],
          pagination: { total: mode === 'empty' ? 0 : 1, pages: mode === 'empty' ? 0 : 1 },
        },
      });
    }
    if (u.pathname.endsWith('/checklist')) return r.fulfill({ json: { data: checklist } });
    if (u.pathname === '/api/churches/manage/test-church')
      return r.fulfill({ json: { data: church, assignedAccounts: [] } });
    if (r.request().method() === 'PUT')
      return r.fulfill({
        status: 503,
        json: { error: { message: 'Guardado temporalmente no disponible' } },
      });
    return r.fulfill({
      json: { data: [], pagination: { pages: 0, total: 0 }, representativePasswordAllowed: true },
    });
  });
  await page.route('**/manage-layout-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/manage-layout.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/manage-layout-test';
  for (const role of ['representative', 'admin']) {
    await page.goto(url + '?role=' + role);
    await page.getByText('1 comunidad administrable', { exact: true }).waitFor();
    assert.equal(
      await page.locator('.manage-filter-fold').evaluate((e) => e.open),
      role === 'admin',
    );
    await page.getByRole('button', { name: /^Administrar / }).click();
    await page.locator('.church-admin-heading').waitFor();
    if (role === 'admin') {
      assert.equal(await page.locator('.admin-control-fold').evaluate((e) => e.open), false);
      await page.locator('.admin-control-fold>summary').focus();
      await page.keyboard.press('Enter');
      assert.ok(await page.getByRole('button', { name: 'Publicar', exact: true }).isVisible());
      await page.locator('.admin-control-fold>summary').press('Enter');
    } else assert.equal(await page.locator('.admin-control-fold').count(), 0);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.locator('.publication-checklist>summary').click();
      await page
        .locator('.publication-checklist')
        .getByRole('button', { name: 'Descripción', exact: true })
        .click();
      await page.waitForFunction(
        () => document.activeElement.getAttribute('aria-label') === 'Descripción',
      );
      await page.locator('.publication-checklist>summary').click();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await fs.mkdir(path.resolve(__dirname, '../.cache/journey'), { recursive: true });
    await page.screenshot({
      path: path.resolve(__dirname, '../.cache/journey/manage-compact-' + role + '.png'),
      fullPage: true,
    });
    for (const label of ['Comunidades vinculadas', 'Eventos', 'Ficha de la iglesia']) {
      await page
        .getByRole('navigation', { name: 'Administración de esta iglesia' })
        .getByRole('button', { name: label, exact: true })
        .click();
      assert.ok(
        await page
          .getByRole('heading', { name: church.identification.name, exact: true })
          .isVisible(),
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await page.getByLabel('Descripción', { exact: true }).fill('Texto conservado tras error');
    await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
    await page
      .getByRole('alert')
      .filter({ hasText: 'Guardado temporalmente no disponible' })
      .first()
      .waitFor();
    assert.equal(
      await page.getByLabel('Descripción', { exact: true }).inputValue(),
      'Texto conservado tras error',
    );
    page.once('dialog', (d) => d.accept());
  }
  for (const state of ['empty', 'error', 'loading']) {
    mode = state;
    await page.goto(url);
    if (state === 'empty') {
      await page.getByText('0 comunidades administrables', { exact: true }).waitFor();
      assert.equal(await page.locator('.pagination').isVisible(), false);
    }
    if (state === 'error') await page.getByRole('button', { name: 'Reintentar listado' }).waitFor();
    if (state === 'loading') {
      await page.getByText('Cargando comunidades…', { exact: true }).waitFor();
      mode = 'normal';
      release();
      await page.getByText('1 comunidad administrable', { exact: true }).waitFor();
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'MANAGE LAYOUT OK: roles, compact filters, keyboard checklist, long titles, no photos, 320/390/1440, all church areas, save error preservation, empty/error/loading.',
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
