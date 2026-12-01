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
  const app = server.listeners('request')[0];
  app.locals.config.cloudinary = { cloudName: 'test-cloud', apiKey: 'key', apiSecret: 'secret' };
  app.locals.mediaFetch = async (url, opts) => ({
    ok: true,
    json: async () => ({
      public_id: opts.body.get('public_id'),
      secure_url:
        'https://res.cloudinary.com/test-cloud/image/upload/' +
        opts.body.get('public_id') +
        '.webp',
    }),
  });
  await backend('supertest')(app)
    .post('/api/auth/register')
    .send({ name: 'Ana', email: 'avatar-ui@example.test', password: 'Password-test-123' })
    .expect(201);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6sAAAAASUVORK5CYII=',
    'base64',
  );
  await context.route('https://res.cloudinary.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: png }),
  );
  await page.goto(url + '/#/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('avatar-ui@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Password-test-123');
  await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('link', { name: 'Configurar perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  const editor = page.getByRole('region', { name: 'Foto de perfil', exact: true });
  await editor.getByRole('img', { name: 'Sin foto de perfil' }).waitFor();
  await page.getByLabel('Nombre público', { exact: true }).fill('Nombre pendiente');
  const chooserEvent = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Cambiar foto', exact: true }).click();
  await (await chooserEvent).setFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Zoom', { exact: true }).fill('2');
  await page.getByLabel('Mover imagen con las flechas del teclado').press('ArrowLeft');
  await page.getByRole('button', { name: 'Descartar foto seleccionada' }).click();
  assert.equal(await page.getByRole('button', { name: 'Subir foto recortada' }).count(), 0);
  await page
    .getByLabel('Cambiar foto de perfil')
    .setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Zoom', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Subir foto recortada' }).click();
  await page.getByRole('status').filter({ hasText: 'Foto de perfil actualizada.' }).waitFor();
  assert.equal(
    await page.getByLabel('Nombre público', { exact: true }).inputValue(),
    'Nombre pendiente',
  );
  const navPhoto = page.getByRole('button', { name: 'Mi perfil', exact: true }).locator('img');
  assert.ok((await navPhoto.getAttribute('src')).includes('koinonia/avatars/'));
  await page.screenshot({ path: path.join(output, 'avatar-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'avatar-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const owner = await User.findOne({ email: 'avatar-ui@example.test' });
  const church = await backend('./src/models/church.model').create({
    identification: { name: 'Comunidad avatar' },
    location: {
      commune: 'Santiago',
      coordinates: { type: 'Point', coordinates: [-70.65, -33.45] },
    },
    metadata: { dataStatus: 'published' },
    createdBy: owner._id,
  });
  await backend('./src/models/experience.model').create({
    church: church._id,
    author: owner._id,
    title: 'Mi experiencia',
    body: 'Esta experiencia de prueba confirma la foto de su autor en la página pública.',
    displayName: 'Ana',
    status: 'approved',
  });
  const guest = await context.newPage();
  await guest.goto(url + '/#/experiencias/' + church.id);
  await guest
    .getByRole('region', { name: 'Experiencias publicadas' })
    .getByRole('img', { name: 'Foto de perfil', exact: true })
    .waitFor();
  await guest.screenshot({ path: path.join(output, 'avatar-experience.png'), fullPage: true });
  await page.getByRole('button', { name: 'Quitar foto de perfil' }).click();
  await page.getByRole('status').filter({ hasText: 'Foto de perfil retirada.' }).waitFor();
  await editor.getByRole('img', { name: 'Sin foto de perfil' }).waitFor();
  assert.equal(await navPhoto.count(), 0);
  await guest.reload();
  await guest
    .getByRole('region', { name: 'Experiencias publicadas' })
    .getByRole('img', { name: 'Sin foto de perfil' })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'AVATAR OK: recorte circular, zoom, teclado, descarte, subida, navegación, conservación de ediciones, eliminación y móvil.',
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
