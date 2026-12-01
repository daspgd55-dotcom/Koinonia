const assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs/promises'),
  { createRequire } = require('node:module'),
  backend = createRequire(path.resolve(__dirname, '../../Backend/package.json'));
const { chromium } = backend('playwright'),
  { MongoMemoryServer } = backend('mongodb-memory-server'),
  { connectDB, disconnectDB } = backend('./src/config/db'),
  { createApp } = backend('./src/app'),
  User = backend('./src/models/user.model'),
  Church = backend('./src/models/church.model'),
  Event = backend('./src/models/event.model'),
  Friend = backend('./src/models/friendship.model'),
  jwt = backend('jsonwebtoken');
let mongo, server, vite, browser;
const secret = 'social-browser-isolated-test-secret-32-plus';
async function main() {
  mongo = await MongoMemoryServer.create({
    binary: {
      version: '8.0.12',
      downloadDir: path.resolve(__dirname, '../../Backend/.cache/mongodb'),
    },
  });
  await connectDB(mongo.getUri('social_browser_test'));
  server = createApp({
    requireVerifiedEmail: false,
    jwtSecret: secret,
    corsOrigins: [],
    enableTestUi: false,
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    envDir: false,
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': `http://127.0.0.1:${server.address().port}` },
    },
  });
  await vite.listen();
  const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const users = await User.create(
      [0, 1].map((i) => ({
        name: 'Amigo ' + i + ' con un nombre público largo para comprobar la presentación en móvil',
        username: 'amigo_' + i,
        email: `amigo${i}@example.test`,
        password: 'test-only-unused-hash',
        onboarding: { status: 'skipped' },
      })),
    ),
    token = (u) =>
      jwt.sign({ sv: 0 }, secret, {
        subject: u.id,
        issuer: 'koinonia',
        audience: 'koinonia-api',
        expiresIn: '1h',
      });
  const church = await Church.create({
      identification: { name: 'Iglesia para compartir' },
      media: [{ type: 'image', category: 'banner', url: 'https://example.test/shared.svg' }],
      location: {
        commune: 'Santiago',
        coordinates: { type: 'Point', coordinates: [-70.65, -33.45] },
      },
      metadata: { dataStatus: 'published', firstPublishedByAdminAt: new Date() },
      createdBy: users[0].id,
    }),
    event = await Event.create({
      churchId: church.id,
      title: 'Encuentro para compartir',
      cover: { url: 'https://example.test/shared.svg', frame: 'wide', source: 'Prueba aislada' },
      startsAt: new Date('2099-01-01'),
      effectiveEndsAt: new Date('2099-01-02'),
      publicationStatus: 'published',
      createdBy: users[0].id,
      updatedBy: users[0].id,
    });
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  const errors = [],
    pages = [];
  for (const u of users) {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    await ctx.route('https://example.test/shared.svg', (r) =>
      r.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="#0f6664"/><text x="30" y="80" fill="white">Imagen de prueba</text></svg>',
      }),
    );
    await ctx.addInitScript(
      (t) => sessionStorage.setItem('koinonia-session', JSON.stringify(t)),
      token(u),
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    pages.push(p);
  }
  const [a, b] = pages;
  await a.goto(url + '/#/amigos');
  await a.getByLabel('Buscar por nombre de usuario').fill('amigo_1');
  await a.getByRole('button', { name: 'Buscar usuario', exact: true }).click();
  await a.getByRole('button', { name: 'Agregar amigo' }).click();
  await a
    .getByText('Solicitud enviada o pendiente. Revisa Solicitudes.', { exact: true })
    .waitFor();
  await b.goto(url + '/#/amigos');
  await b.getByRole('button', { name: 'Notificaciones, 1 sin leer', exact: true }).click();
  await b
    .getByRole('region', { name: 'Notificaciones pendientes' })
    .getByRole('link', { name: /Amigo 0/ })
    .click();
  await b.getByRole('button', { name: 'Aceptar solicitud', exact: true }).click();
  await b.getByRole('button', { name: 'Amigos', exact: true }).click();
  await b.getByRole('button', { name: 'Abrir chat', exact: true }).click();
  const f = await Friend.findOne({ status: 'accepted' });
  const openB = async () => {
    await b.locator('nav[aria-label="Navegación principal"] .chat-toggle').click();
    await b
      .locator('.chat-list')
      .getByRole('button', { name: /Amigo 0/ })
      .click();
  };
  await a.goto(url + '/#/amigos?id=' + f.id);
  await a.getByLabel('Mensaje', { exact: true }).fill('Hola, nos vemos pronto.');
  await a.getByRole('button', { name: 'Enviar mensaje', exact: true }).click();
  await a.getByText('Hola, nos vemos pronto.', { exact: true }).waitFor();
  await b.reload();
  await openB();
  await b.getByText('Hola, nos vemos pronto.', { exact: true }).waitFor();
  await b.getByLabel('Mensaje', { exact: true }).fill('De acuerdo.');
  await b.getByRole('button', { name: 'Enviar mensaje', exact: true }).click();
  await b.getByText('De acuerdo.', { exact: true }).waitFor();
  await b.getByLabel('Mensaje', { exact: true }).fill('Borrador conservado');
  await b.getByRole('button', { name: 'Minimizar mensajes', exact: true }).click();
  await backend('supertest')(server)
    .post('/api/friends/' + f.id + '/messages')
    .set('Authorization', 'Bearer ' + token(users[0]))
    .send({ clientId: require('node:crypto').randomUUID(), text: 'Pendiente mientras minimizado' })
    .expect(200);
  await b.evaluate(() => window.dispatchEvent(new Event('social-changed')));
  await b.getByRole('button', { name: 'Mensajes, 1 sin leer', exact: true }).waitFor();
  await b.getByRole('button', { name: 'Notificaciones', exact: true }).waitFor();
  await b.evaluate(() => {
    location.hash = '/eventos';
  });
  await b.getByRole('button', { name: 'Maximizar mensajes', exact: true }).click();
  assert.equal(await b.getByLabel('Mensaje', { exact: true }).inputValue(), 'Borrador conservado');
  assert.equal(
    await b.getByLabel('Mensaje', { exact: true }).evaluate((e) => e === document.activeElement),
    true,
  );
  assert.equal(
    await b.locator('#chat-window').evaluate((e) => getComputedStyle(e).position),
    'fixed',
  );
  await b.getByRole('button', { name: 'Cerrar mensajes', exact: true }).click();
  await b.locator('#chat-window').waitFor({ state: 'hidden' });
  assert.equal(await b.locator('.chat-toggle').evaluate((e) => e === document.activeElement), true);
  await b.locator('nav[aria-label="Navegación principal"] .chat-toggle').click();
  assert.equal(await b.getByLabel('Mensaje', { exact: true }).inputValue(), 'Borrador conservado');
  await b.setViewportSize({ width: 390, height: 420 });
  await b.getByLabel('Mensaje', { exact: true }).focus();
  await b.waitForTimeout(100);
  assert.ok(
    await b.locator('#chat-window').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight + 1;
    }),
  );
  assert.ok(
    await b.getByRole('button', { name: 'Enviar mensaje', exact: true }).evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom <= innerHeight + 1 && r.top >= 0;
    }),
  );
  await b.setViewportSize({ width: 1360, height: 900 });
  await b.getByLabel('Mensaje', { exact: true }).fill('');
  for (const [kind, r] of [
    ['iglesia', church],
    ['evento', event],
  ]) {
    await a.goto(url + '/#/' + kind + '/' + r.id);
    assert.equal(await a.getByRole('button', { name: 'Copiar enlace', exact: true }).count(), 0);
    await a.getByRole('button', { name: 'Enviar a amigo', exact: true }).click();
    await a
      .locator('.chat-list')
      .getByRole('button', { name: /Amigo 1/ })
      .click();
    const input = a.getByLabel('Mensaje', { exact: true });
    assert.ok((await input.inputValue()).includes('/#/' + kind + '/' + r.id));
    const Message = backend('./src/models/message.model');
    assert.equal(await Message.countDocuments({ friendship: f.id, 'resource.id': r.id }), 0);
    await a.getByRole('button', { name: 'Enviar mensaje', exact: true }).click();
    await input.waitFor();
    await a
      .getByRole('link', {
        name: new RegExp(
          kind === 'iglesia'
            ? 'Iglesia: Iglesia para compartir'
            : 'Evento: Encuentro para compartir',
        ),
      })
      .waitFor();
  }

  await b.reload();
  await openB();
  await b.getByRole('link', { name: 'Iglesia: Iglesia para compartir →', exact: true }).waitFor();
  await b.getByRole('link', { name: 'Evento: Encuentro para compartir →', exact: true }).waitFor();
  assert.equal(await b.locator('.chat-resource-image').count(), 2);
  await b.setViewportSize({ width: 390, height: 844 });
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.ok((await b.locator('.chat-day').count()) > 0);
  assert.ok(/\d{1,2}:\d{2} (AM|PM)/.test(await b.locator('.chat-time').first().textContent()));
  const sendBox = await b
    .getByRole('button', { name: 'Enviar mensaje', exact: true })
    .boundingBox();
  assert.ok(
    sendBox && sendBox.y + sendBox.height <= 844,
    'Botón de envío visible en la ventana móvil',
  );
  await fs.mkdir(path.resolve(__dirname, '../.cache/journey'), { recursive: true });
  await b.screenshot({
    path: path.resolve(__dirname, '../.cache/journey/social-mobile.png'),
    fullPage: true,
  });
  await Church.updateOne({ _id: church.id }, { $set: { 'metadata.dataStatus': 'draft' } });
  await b.reload();
  await openB();
  await b.getByText('Publicación no disponible', { exact: true }).first().waitFor();
  assert.equal(await b.locator('.social-resource').count(), 0);
  const guest = await browser.newPage();
  guest.setDefaultTimeout(15000);
  await guest.goto(url + '/#/registro');
  await guest.getByLabel('Nombre de usuario', { exact: false }).fill('amigo_0');
  await guest.getByText('Ese nombre ya está en uso.', { exact: true }).waitFor();
  await guest.getByLabel('Nombre de usuario', { exact: false }).fill('nuevo_amigo');
  await guest.getByText('Disponible', { exact: true }).waitFor();
  await guest.getByLabel('Correo electrónico', { exact: true }).fill('nuevo@example.test');
  await guest.getByLabel('Contraseña', { exact: true }).fill('Test-only-12345');
  await guest.getByRole('button', { name: 'Crear mi cuenta', exact: false }).click();
  await guest.waitForURL('**/#/encuesta');
  assert.ok(await User.exists({ username: 'nuevo_amigo' }));
  assert.deepEqual(errors, []);
  console.log(
    'CHAT FLOTANTE UI OK: solicitudes en campana, mensajes separados, minimizar/cerrar, borrador y navegación persistentes,  registro/disponibilidad, solicitud y aceptación, mensajes entre dos sesiones, compartir iglesia/evento, privacidad dinámica y móvil.',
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
    if (server) {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    }
    await disconnectDB();
    await mongo?.stop();
  });
