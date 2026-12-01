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
  let release;
  await page.route('**/api/**', async (r) => {
    if (r.request().method() === 'POST' || r.request().method() === 'PATCH')
      return r.fulfill({
        status: 503,
        json: { error: { message: 'Error de prueba: conserva tus cambios' } },
      });
    if (r.request().url().endsWith('/auth/mfa')) {
      await new Promise((resolve) => (release = resolve));
      return r.fulfill({ json: { enabled: false, configured: false, required: false } });
    }
    return r.fulfill({ json: { data: [], pagination: { pages: 0, total: 0 } } });
  });
  await page.route('**/profile-layout-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/profile-layout.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/profile-layout-test';
  await page.goto(url);
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  await page.getByLabel('Nombre público', { exact: true }).fill('Cambio que debe conservarse');
  await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Error de prueba' }).first().waitFor();
  assert.equal(
    await page.getByLabel('Nombre público', { exact: true }).inputValue(),
    'Cambio que debe conservarse',
  );
  assert.ok(await page.getByRole('img', { name: 'Sin foto de perfil' }).first().isVisible());
  page.once('dialog', (d) => d.dismiss());
  await page.locator('a[href="#/cuenta"]').first().click();
  assert.equal(
    await page.getByLabel('Nombre público', { exact: true }).inputValue(),
    'Cambio que debe conservarse',
  );
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Cancelar edición' }).click();
  await page.getByRole('button', { name: 'Buscar iglesia', exact: true }).click();
  await page.getByText('No encontramos iglesias con ese nombre.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Editar preferencias', exact: true }).click();
  const group = page.locator('.preference-group').nth(1);
  assert.equal(await group.evaluate((e) => e.open), false);
  assert.ok((await group.locator('summary').innerText()).includes('Campamentos'));
  await group.locator('summary').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Confraternidades', exact: true }).click();
  await group.locator('summary').click();
  assert.ok((await group.locator('summary').innerText()).includes('Confraternidades'));
  await group.locator('summary').click();
  assert.equal(
    await page
      .getByRole('button', { name: 'Confraternidades', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.locator('h1').focus();
  assert.equal(await page.locator('h1').evaluate((e) => getComputedStyle(e).outlineStyle), 'none');
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  await fs.mkdir(path.resolve(__dirname, '../.cache/journey'), { recursive: true });
  await page.screenshot({
    path: path.resolve(__dirname, '../.cache/journey/profile-preferences-refined.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Cuenta de prueba' }).click();
  await page.getByRole('heading', { name: 'Cuenta y seguridad', exact: true }).waitFor();
  await page.getByLabel('Contraseña actual', { exact: true }).fill('Test-password-123');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('New-password-123');
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('New-password-123');
  await page.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Error de prueba' }).first().waitFor();
  assert.equal(
    await page.getByLabel('Nueva contraseña', { exact: true }).inputValue(),
    'New-password-123',
  );
  assert.equal(
    await page.getByRole('region', { name: 'Segundo factor administrativo' }).count(),
    0,
  );
  await page.goto(url + '?role=admin');
  await page.getByRole('button', { name: 'Cuenta de prueba' }).click();
  await page.getByText('Cargando seguridad…', { exact: true }).waitFor();
  release();
  await page
    .getByText('La configuración del segundo factor aún no está disponible en este servidor.')
    .waitFor();
  console.log(
    'PROFILE LAYOUT OK: grouped answers retained, keyboard/focus, long name, no avatar, empty list, save errors, account/MFA loading and roles, mobile/desktop.',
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
