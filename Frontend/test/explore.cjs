const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs/promises');
const { createRequire } = require('node:module');
const backend = createRequire(path.resolve(__dirname, '../../Backend/package.json'));
const { chromium } = backend('playwright');
const { MongoMemoryServer } = backend('mongodb-memory-server');
const { connectDB, disconnectDB } = backend('./src/config/db');
const { createApp } = backend('./src/app');
const User = backend('./src/models/user.model');
let mongo, server, vite, browser;
const output = path.resolve(__dirname, '../.cache/journey');
async function main() {
  await fs.mkdir(output, { recursive: true });
  mongo = await MongoMemoryServer.create({
    binary: {
      version: '8.0.12',
      downloadDir: path.resolve(__dirname, '../../Backend/.cache/mongodb'),
    },
  });
  await connectDB(mongo.getUri('koinonia_web_test'));
  server = createApp({
    requireVerifiedEmail: false,
    jwtSecret: 'web-test-only-secret-longer-than-32-characters',
    corsOrigins: [],
    enableTestUi: false,
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': `http://127.0.0.1:${server.address().port}` },
    },
  });
  await vite.listen();
  const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);

  const Church = backend('./src/models/church.model'),
    mongoose = backend('mongoose');
  await Church.create(
    Array.from({ length: 14 }, (_, i) => ({
      identification: { name: `Comunidad ${String(i + 1).padStart(2, '0')}` },
      verification: { source: 'PRIVATE-ORIGIN' },
      media: [1, 2, 3, 4, 5].map((n) => ({
        type: 'image',
        url: 'https://images.example.test/' + n + '.png',
        title: 'Imagen ' + n,
      })),
      location: {
        commune: i === 0 ? 'Providencia' : 'Santiago',
        coordinates: { type: 'Point', coordinates: [-70.65 + i * 0.001, -33.45] },
      },
      christianIdentity: {
        branch: 'Protestante',
        denomination: i === 0 ? 'Metodista' : 'Bautista',
      },
      meetings: [{ type: 'Culto', schedule: [{ day: 'Domingo', startTime: '11:00' }] }],
      community: { activities: ['Voluntariado'] },
      metadata: { dataStatus: 'published', testData: true },
      createdBy: new mongoose.Types.ObjectId(),
    })),
  );
  await Church.init();
  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await page.route('https://images.example.test/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="teal"/></svg>',
    }),
  );
  await page.addInitScript(() => {
    window.motionEvents = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      window.motionEvents.push({
        card: this.matches('.church-card'),
        page: this.matches('.page-motion'),
      });
      return animate.call(this, frames, options);
    };
  });
  await page.goto(url + '/#/explorar');
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  assert.equal(await page.locator('.church-card').count(), 12);
  await page.waitForFunction(
    () => window.motionEvents.some((e) => e.page) && window.motionEvents.some((e) => e.card),
  );
  const beforeScroll = await page.evaluate(() => window.motionEvents.filter((e) => e.card).length);
  await page.keyboard.press('End');
  await page.waitForFunction(
    (n) => window.motionEvents.filter((e) => e.card).length > n,
    beforeScroll,
  );
  await page.keyboard.press('Home');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(
    await page.locator('.page-motion').evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  await page.reload();
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  assert.equal(await page.evaluate(() => window.motionEvents.length), 0);
  assert.equal(
    await page
      .locator('.church-card')
      .first()
      .evaluate((el) => getComputedStyle(el).opacity),
    '1',
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  assert.equal(await page.locator('.search-card-photo').count(), 12);
  await page
    .locator('.church-card')
    .first()
    .getByText('Culto · Domingo 11:00', { exact: true })
    .waitFor();
  await page.locator('.church-card').first().getByText('Voluntariado', { exact: true }).waitFor();
  if (!(await page.locator('.filter-panel').evaluate((e) => e.open)))
    await page.locator('.filter-panel>summary').click();
  await page.getByLabel('Comuna', { exact: true }).fill('Providencia');
  await page.getByRole('status').filter({ hasText: 'Tienes cambios sin aplicar' }).waitFor();
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await page
    .getByRole('button', { name: 'Quitar filtro Comuna: Providencia', exact: true })
    .click();
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await page.getByText('Página 2 de 2', { exact: true }).waitFor();
  assert.equal(await page.locator('.church-card').count(), 2);
  if (!(await page.locator('.filter-panel').evaluate((e) => e.open)))
    await page.locator('.filter-panel>summary').click();
  await page.getByLabel('Comuna', { exact: true }).fill('Providencia');
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await page.getByRole('status').filter({ hasText: '1 comunidad encontrada' }).waitFor();
  await page.getByRole('link', { name: 'Ver comunidad Comunidad 01' }).click();
  await page.getByRole('heading', { name: 'Comunidad 01', exact: true }).waitFor();
  await page.getByText('Domingo 11:00', { exact: true }).waitFor();
  assert.equal(await page.getByText('PRIVATE-ORIGIN').count(), 0);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(5200);
  assert.equal(
    await page
      .getByRole('button', { name: 'Ver foto 2', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.getByRole('button', { name: 'Ampliar foto', exact: true }).click();
  await page.getByRole('dialog', { name: 'Foto ampliada', exact: true }).waitFor();
  await page.getByLabel('Zoom de foto', { exact: true }).fill('2');
  assert.equal(
    await page.locator('.photo-zoom-scroll').evaluate((el) => el.scrollWidth > el.clientWidth),
    true,
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ver foto 3', exact: true }).click();
  assert.equal(
    await page
      .getByRole('button', { name: 'Ver foto 3', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.screenshot({ path: path.join(output, 'detail-gallery-desktop.png'), fullPage: true });

  await page.getByRole('link', { name: 'Volver a resultados' }).click();
  assert.equal(await page.getByLabel('Comuna', { exact: true }).inputValue(), 'Providencia');
  assert.equal(await page.locator('.church-card').count(), 1);
  if (!(await page.locator('.filter-panel').evaluate((e) => e.open)))
    await page.locator('.filter-panel>summary').click();
  await page.getByRole('button', { name: 'Limpiar búsqueda y filtros' }).click();
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success, error) => error({ code: 1 }) },
    }),
  );
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await page.getByRole('alert').filter({ hasText: 'No pudimos obtener' }).waitFor();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success) =>
          success({ coords: { latitude: -33.45, longitude: -70.65 } }),
      },
    }),
  );
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await page.getByRole('slider').fill('2');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await page.getByText('A 0.0 km en línea recta', { exact: true }).waitFor();
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/churches/search?') && r.url().includes('sort=name'),
    ),
    page.getByLabel('Ordenar por', { exact: true }).selectOption('name'),
  ]);
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/churches/search?') && r.url().includes('sort=distance'),
    ),
    page.getByLabel('Ordenar por', { exact: true }).selectOption('distance'),
  ]);
  await page.getByRole('button', { name: 'Mapa', exact: true }).click();
  await page.getByRole('note').filter({ hasText: 'de un total de 14 resultados' }).waitFor();
  await page.locator('.leaflet-marker-icon').first().waitFor();
  assert.equal(await page.locator('.leaflet-marker-icon').count(), 12);
  await page.getByRole('alert').filter({ hasText: 'El fondo del mapa' }).waitFor();
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  await page.screenshot({ path: path.join(output, '05-explore-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !document.querySelector('.filter-panel').open);
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.ok((await page.locator('.church-card').first().boundingBox()).y < 844);
  await page.screenshot({ path: path.join(output, '06-explore-mobile.png'), fullPage: true });
  await page.screenshot({ path: path.join(output, 'explore-mobile-viewport.png') });
  await page.locator('.filter-panel>summary').click();
  await page.getByLabel('Actividad', { exact: true }).selectOption('Voluntariado');
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.filter-panel').open);
  await page
    .getByRole('button', { name: 'Quitar filtro Actividad: Voluntariado', exact: true })
    .click();
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('link', { name: 'Ver comunidad Comunidad 01' }).click();
  await page.getByRole('heading', { name: 'Comunidad 01', exact: true }).waitFor();
  await page.screenshot({ path: path.join(output, '07-detail-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('link', { name: 'Volver a resultados' }).click();
  await page.getByLabel('Nombre de iglesia o comunidad').fill('Sin coincidencias');
  await page.getByRole('button', { name: 'Buscar comunidades' }).click();
  await page.getByRole('heading', { name: 'No encontramos coincidencias' }).waitFor();
  await page.route('**/api/churches/search?**', (r) => r.abort());
  await page.getByRole('button', { name: 'Ver todas las comunidades' }).click();
  await page.getByRole('button', { name: 'Reintentar búsqueda' }).waitFor();
  await page.unroute('**/api/churches/search?**');
  await page.getByRole('button', { name: 'Reintentar búsqueda' }).click();
  await page.getByRole('status').filter({ hasText: '14 comunidades encontradas' }).waitFor();
  const categorized = await Church.findOne({ 'identification.name': 'Comunidad 01' });
  categorized.community = {
    musicalStyles: ['Góspel', 'Música Cristiana Contemporánea (MCC) / Worship'],
    culturalStyle: 'Estilo Contemporáneo',
  };
  categorized.leadership = {
    mainLeader: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Pastor de prueba',
      role: 'Pastor',
    },
    otherLeaders: [
      { name: 'Representante sin foto', role: 'Encargada' },
      { name: 'Otro representante', role: 'Pastor' },
    ],
  };
  categorized.media = ['facilities', 'meetings', 'activities', 'representatives', 'banner'].map(
    (category, i) => ({
      type: 'image',
      category,
      ...(category === 'representatives'
        ? { leaderId: '11111111-1111-4111-8111-111111111111', frame: 'circle' }
        : {}),
      url: 'https://images.example.test/' + (i + 1) + '.png',
    }),
  );
  await categorized.save();
  await page.goto(url + '/#/iglesia/' + categorized.id);
  await page.getByRole('heading', { name: 'Comunidad 01', exact: true }).waitFor();
  await page.getByText('Vida de comunidad', { exact: true }).click();
  assert.equal(
    await page.locator('.detail-banner-media .community-cover').getAttribute('src'),
    'https://images.example.test/5.png',
  );
  assert.equal(
    await page.locator('[aria-label="Instalaciones"] .community-cover').getAttribute('src'),
    'https://images.example.test/1.png',
  );
  assert.equal(
    await page
      .locator('[aria-label="Fotos y videos de reuniones"] .community-cover')
      .getAttribute('src'),
    'https://images.example.test/2.png',
  );
  assert.equal(
    await page
      .locator('[aria-label="Eventos, actividades y recuerdos"] .community-cover')
      .getAttribute('src'),
    'https://images.example.test/3.png',
  );
  assert.equal(
    await page
      .locator('[aria-label="Foto de Pastor de prueba"] .community-cover')
      .getAttribute('src'),
    'https://images.example.test/4.png',
  );
  await page.getByRole('heading', { name: 'Estilos musicales', exact: true }).waitFor();
  await page.getByText('Góspel', { exact: true }).waitFor();
  await page.getByText(/Estilo Contemporáneo/).waitFor();
  const representatives = page.getByRole('region', { name: 'Representantes', exact: true });
  assert.equal(
    await representatives.getByRole('heading', { name: 'Representantes', exact: true }).count(),
    1,
  );
  assert.equal(await representatives.locator('.leader-profile').count(), 3);
  assert.equal(await representatives.locator('.gallery-enlarge').count(), 0);
  assert.equal(
    await page.getByRole('heading', { name: 'Otros Representantes', exact: true }).count(),
    0,
  );
  await representatives.getByRole('button', { name: 'Ampliar foto', exact: true }).click();
  await representatives.getByRole('dialog', { name: 'Foto ampliada' }).waitFor();
  await representatives.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await representatives.screenshot({ path: path.join(output, 'representatives-mobile.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  await representatives.screenshot({ path: path.join(output, 'representatives-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(output, 'categorized-media-mobile.png'),
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  categorized.media = [];
  await categorized.save();
  await page.reload();
  await page.getByRole('heading', { name: 'Comunidad 01', exact: true }).waitFor();
  assert.equal(await page.locator('.categorized-media,.detail-banner-media').count(), 0);
  await page.getByText('Vida de comunidad', { exact: true }).click();
  assert.equal(await page.locator('.leader-profile').count(), 3);
  const compact = await page.locator('.leader-profile').first().boundingBox();
  assert.ok(compact.height < 100);
  await page
    .getByRole('region', { name: 'Representantes', exact: true })
    .screenshot({ path: path.join(output, 'representatives-no-photos.png') });

  assert.deepEqual(errors, []);
  console.log(
    'EXPLORAR OK: API real aislada, filtros, paginación, ficha, vuelta con contexto, GPS permitido/denegado, mapa sin red, vacío, reintento y móvil.',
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
    if (server) {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    }
    await disconnectDB();
    if (mongo) await mongo.stop();
  });
