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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://challenges.cloudflare.com/**', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: `window.turnstile={render:(el,o)=>{el.innerHTML='<button type="button">Resolver prueba</button><button type="button">Vencer prueba</button><button type="button">Error prueba</button>';const b=el.querySelectorAll('button');b[0].onclick=()=>o.callback('isolated-proof');b[1].onclick=()=>o['expired-callback']();b[2].onclick=()=>o['error-callback']();window.testWidget=el;return 'widget';},remove:()=>{if(window.testWidget)window.testWidget.innerHTML='';}};`,
    }),
  );
  let proofs = 0;
  await page.route('**/api/**', (r) => {
    const req = r.request(),
      action = req.url().split('/').at(-1);
    if (req.method() !== 'POST') return r.fulfill({ json: {} });
    if (req.headers()['x-captcha-token']) {
      proofs++;
      return r.fulfill({
        status: 400,
        json: { error: { code: 'TEST_ERROR', message: 'Prueba completada; datos conservados.' } },
      });
    }
    return r.fulfill({
      status: 403,
      json: {
        error: {
          code: 'CAPTCHA_REQUIRED',
          message: 'Comprobación requerida',
          details: { captcha: { provider: 'turnstile', siteKey: 'isolated', action } },
        },
      },
    });
  });
  for (const [route, button] of [
    ['login', 'Iniciar sesión →'],
    ['registro', 'Crear mi cuenta →'],
    ['recuperar', 'Enviar enlace de recuperación'],
    ['verificar-correo', 'Enviar enlace'],
  ]) {
    await page.goto(url + '/#/' + route);
    await page.getByLabel('Correo electrónico', { exact: true }).fill('captcha@example.test');
    if (['login', 'registro'].includes(route))
      await page.getByLabel('Contraseña', { exact: true }).fill('Isolated-password-123');
    if (route === 'registro')
      await page.getByLabel('Nombre de usuario', { exact: false }).fill('captcha_user');
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button', { name: 'Resolver prueba', exact: true }).click();
    await page.getByRole('button', { name: 'Vencer prueba', exact: true }).click();
    assert.equal(
      await page.getByRole('button', { name: 'Continuar', exact: true }).isDisabled(),
      true,
    );
    await page.getByRole('button', { name: 'Renovar', exact: true }).click();
    await page.getByRole('button', { name: 'Error prueba', exact: true }).click();
    await page.getByText('No pudimos cargar la comprobación. Pulsa Renovar.').waitFor();
    await page.getByRole('button', { name: 'Renovar', exact: true }).click();
    await page.getByRole('button', { name: 'Resolver prueba', exact: true }).click();
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal(
      await page.getByLabel('Correo electrónico', { exact: true }).inputValue(),
      'captcha@example.test',
    );
    if (['login', 'registro'].includes(route))
      assert.equal(
        await page.getByLabel('Contraseña', { exact: true }).inputValue(),
        'Isolated-password-123',
      );
    if (route === 'registro')
      await page.getByLabel('Nombre de usuario', { exact: false }).fill('captcha_user');
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal(
      await page.getByLabel('Correo electrónico', { exact: true }).inputValue(),
      'captcha@example.test',
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
  }
  assert.equal(proofs, 4);
  assert.deepEqual(errors, []);
  console.log(
    'CAPTCHA WEB OK: cuatro formularios, renovación, expiración, error, Escape, móvil y datos conservados.',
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
