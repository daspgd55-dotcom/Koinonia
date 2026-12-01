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
  await page.route('https://images.test/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#0F6664"/><text x="35" y="110" fill="white" font-size="36">LOGO</text></svg>',
    }),
  );
  let mode = 'data';
  await page.route('**/api/**', async (r) => {
    const u = r.request().url();
    let data = { data: [], pagination: { total: 0, pages: 0 } };
    if (u.endsWith('/followers/count')) data = { data: { followers: 12 } };
    if (u.endsWith('/churches/church1'))
      data = { data: { _id: 'church1', identification: { name: 'Prueba' } } };
    if (u.endsWith('/communities/community1')) {
      if (mode === 'error')
        return r.fulfill({ status: 404, json: { error: { message: 'No disponible' } } });
      data = {
        data: {
          _id: 'community1',
          churchId: 'church1',
          church: { name: 'Iglesia de origen' },
          name: 'Comunidad vinculada con un nombre largo '.repeat(3),
          type: 'youth',
          media: [
            {
              type: 'image',
              category: 'logo',
              frame: 'circle',
              url: 'https://images.test/logo.svg',
            },
          ],
          description: 'Descripción pública',
          audience: ['Jóvenes'],
          leaders: [{ name: 'Persona de prueba', role: 'Responsable' }],
          location: { mode: 'custom', custom: { address: 'Calle 123', commune: 'Santiago' } },
          contact: { website: 'https://example.test' },
        },
      };
    }
    return r.fulfill({ json: data });
  });
  await page.route('**/public-profiles-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/public-profiles.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/public-profiles-test';
  await page.goto(url);
  await page.getByText('12 seguidores', { exact: true }).waitFor();
  assert.ok(await page.locator('.church-logo .gallery-stage img').isVisible());
  assert.equal(
    await page.locator('.church-heading-text .follow-count').innerText(),
    '12 seguidores',
  );
  assert.equal(await page.locator('.banner-profile-actions .follow-count').count(), 0);
  assert.equal(
    await page.locator('.profile-meetings .gallery-stage img').getAttribute('alt'),
    'Logo ubicado en reuniones',
  );
  assert.equal(await page.getByAltText('Solo recomendación', { exact: true }).count(), 0);
  assert.ok(await page.getByRole('heading', { name: 'Visítanos' }).isVisible());
  assert.ok(await page.getByText('✓ Iglesia verificada', { exact: true }).isVisible());
  assert.equal(await page.getByText('Seguir y compartir', { exact: true }).count(), 0);
  assert.equal(await page.locator('.detail-banner .public-profile-actions').count(), 1);
  await page.locator('.banner-profile-actions button').first().focus();
  assert.ok(
    await page
      .locator('.banner-profile-actions button')
      .first()
      .evaluate((e) => e === document.activeElement),
  );
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  const about = page.getByRole('tab', { name: 'Sobre la iglesia', exact: true });
  await about.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(
    await page
      .getByRole('tab', { name: 'Comunidades y eventos', exact: true })
      .getAttribute('aria-selected'),
    'true',
  );
  assert.equal(await page.getByRole('heading', { name: 'Visítanos' }).isVisible(), false);
  await page.keyboard.press('End');
  assert.equal(
    await page
      .getByRole('tab', { name: 'Experiencias y Testimonios', exact: true })
      .getAttribute('aria-selected'),
    'true',
  );
  await page.keyboard.press('Home');
  assert.equal(await about.getAttribute('aria-selected'), 'true');
  assert.ok(await page.getByText('Consulta la bienvenida al llegar.', { exact: true }).isVisible());
  assert.equal(await page.getByText('Tu primera visita', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Sitio web', exact: true }).innerText(), '');
  await page.screenshot({
    path: path.resolve(__dirname, '../.cache/journey/public-church-refined.png'),
    fullPage: true,
  });
  await page.goto(url + '?empty');
  await page.getByText('12 seguidores', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Visítanos' }).count(), 0);
  assert.equal(await page.getByText('Vida de comunidad', { exact: true }).count(), 0);
  assert.ok(
    await page.getByRole('tab', { name: 'Experiencias y Testimonios', exact: true }).isVisible(),
  );
  await page.goto(url + '?order');
  await page.getByText('Orden del perfil público', { exact: true }).click();
  for (let i = 0; i < 5; i++)
    await page.getByRole('button', { name: 'Subir Contacto y enlaces', exact: true }).click();
  assert.equal(
    await page
      .locator('.church-profile-panel')
      .first()
      .locator(':scope > :first-child summary')
      .innerText(),
    'Contacto y enlaces',
  );
  await page.getByRole('button', { name: 'Restablecer orden', exact: true }).click();
  assert.equal(
    await page
      .locator('.church-profile-panel')
      .first()
      .locator(':scope > :first-child h2')
      .innerText(),
    'Visítanos',
  );
  await page.goto(url + '?linked');
  await page.getByRole('heading', { level: 1 }).waitFor();
  assert.equal(await page.locator('.verification-badge').count(), 0);
  assert.ok(await page.locator('.community-logo .gallery-stage img').isVisible());
  assert.equal(await page.locator('.linked-public-media').count(), 0);
  assert.equal(
    await page
      .getByRole('link', { name: 'Comunidad de Iglesia de origen', exact: true })
      .getAttribute('href'),
    '#/iglesia/church1',
  );
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  await page.screenshot({
    path: path.resolve(__dirname, '../.cache/journey/public-linked-refined.png'),
    fullPage: true,
  });
  mode = 'error';
  await page.reload();
  await page.getByRole('heading', { name: 'Comunidad no disponible', exact: true }).waitFor();
  assert.equal(await page.getByText('Persona de prueba', { exact: true }).count(), 0);
  console.log(
    'PUBLIC PROFILES OK: identity, secondary actions, keyboard, empty sections, long titles, no photos, mobile/desktop, unavailable linked content.',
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
