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
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);

  const request = backend('supertest'),
    Church = backend('./src/models/church.model'),
    Community = backend('./src/models/linked-community.model'),
    Event = backend('./src/models/event.model');
  const users = {};
  for (const [name, role] of [
    ['admin', 'admin'],
    ['rep', 'representative'],
    ['other', 'representative'],
  ]) {
    await request(server)
      .post('/api/auth/register')
      .send({ email: name + '@event-ui.test', password: 'Event-ui-test-123', name })
      .expect(201);
    users[name] = await User.findOneAndUpdate(
      { email: name + '@event-ui.test' },
      { $set: { role, 'onboarding.status': 'completed' } },
      { returnDocument: 'after' },
    );
  }
  const seed = (name, rep, metadata) =>
    Church.create({
      identification: { name },
      location: {
        commune: 'Santiago',
        address: 'Dirección original',
        coordinates: { type: 'Point', coordinates: [-70.65, -33.45] },
      },
      metadata,
      createdBy: users.admin.id,
      representatives: [users[rep].id],
    });
  const c = await seed('Iglesia de eventos', 'rep', {
      dataStatus: 'published',
      firstPublishedByAdminAt: new Date(),
    }),
    other = await seed('Iglesia ajena', 'other', {
      dataStatus: 'published',
      firstPublishedByAdminAt: new Date(),
    });
  const group = await Community.create({
    churchId: c.id,
    name: 'Voluntariado',
    type: 'ministry',
    status: 'published',
    createdBy: users.admin.id,
    updatedBy: users.admin.id,
  });
  async function login(name) {
    await page.goto(url + '/#/login');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(name + '@event-ui.test');
    await page.getByLabel('Contraseña', { exact: true }).fill('Event-ui-test-123');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).waitFor();
    await page.goto(url + '/#/administracion');
  }
  async function enter(name) {
    await page.getByRole('button', { name: 'Administrar ' + name, exact: false }).click();
    await page.getByRole('button', { name: 'Eventos', exact: true }).click();
    await page.getByRole('button', { name: 'Crear evento', exact: true }).waitFor();
  }
  async function logout() {
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  }
  async function fill(name) {
    await page.getByLabel('Nombre del evento', { exact: true }).fill(name);
    await page
      .getByLabel('Descripción del evento', { exact: true })
      .fill('Un encuentro abierto al barrio');
    await page.getByLabel('Inicio', { exact: true }).fill('2099-10-15T19:00');
    await page.getByRole('button', { name: 'Usar dirección de la iglesia', exact: true }).click();
  }
  async function save() {
    await page.getByRole('button', { name: 'Guardar evento', exact: true }).click();
    await page.getByText('Evento guardado.', { exact: true }).waitFor();
  }
  await login('rep');
  assert.equal(
    await page.getByRole('button', { name: 'Administrar Iglesia ajena', exact: false }).count(),
    0,
  );
  await enter(c.identification.name);
  await page.getByRole('button', { name: 'Crear evento', exact: true }).click();
  await page.getByLabel('Nombre del evento', { exact: true }).fill('Jornada del barrio');
  await page.getByRole('button', { name: 'Jóvenes', exact: true }).click();
  await page.getByLabel('Otro público', { exact: true }).fill('Vecinos del barrio');
  await page.getByLabel('Otro público', { exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Vecinos del barrio', exact: true }).waitFor();
  await save();
  let e = await Event.findOne({ title: 'Jornada del barrio' });
  assert.equal(e.publicationStatus, 'draft');
  assert.deepEqual(e.audience, ['Jóvenes', 'Vecinos del barrio']);
  await page.getByRole('button', { name: 'Descripción →', exact: true }).click();
  assert.ok(
    await page
      .getByLabel('Descripción del evento', { exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  assert.equal(
    await page.getByRole('button', { name: 'Publicar evento', exact: true }).isDisabled(),
    true,
  );
  await fill('Jornada del barrio');
  await page.getByLabel('Organizador', { exact: true }).selectOption(group.id);
  await page.getByText('Participación y contacto', { exact: true }).click();
  await page.getByLabel('Correo oficial', { exact: true }).fill('privado@example.test');
  await page.getByLabel('Ocultar correo oficial del perfil público', { exact: true }).check();
  await page.getByRole('button', { name: 'Vista previa del evento', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Vista previa del evento', exact: true });
  assert.equal(await preview.getByText('privado@example.test', { exact: false }).count(), 0);
  assert.equal(await page.locator('.event-form').isVisible(), false);
  await page.getByRole('button', { name: 'Cerrar vista previa', exact: true }).click();
  assert.equal(await page.locator('.event-form').isVisible(), true);
  await save();
  e = await Event.findById(e.id);
  assert.equal(e.startsAt.toISOString(), '2099-10-15T22:00:00.000Z');
  assert.equal(e.location.address, 'Dirección original');
  const app = server.listeners('request')[0];
  app.locals.config.cloudinary = { cloudName: 'event-ui', apiKey: 'test', apiSecret: 'test' };
  app.locals.mediaFetch = async (u, o) => ({
    ok: true,
    json: async () => ({
      public_id: o.body.get('public_id'),
      secure_url:
        'https://res.cloudinary.com/event-ui/image/upload/' + o.body.get('public_id') + '.webp',
    }),
  });
  const png = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 100;
      c.height = 60;
      c.getContext('2d').fillRect(0, 0, 100, 60);
      return c.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );
  await page.route('https://res.cloudinary.com/**', (r) =>
    r.fulfill({ contentType: 'image/png', body: png }),
  );
  await page.getByText('Imagen de portada', { exact: true }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'portada.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Subir foto recortada', exact: true }).click();
  await page
    .getByText('Portada guardada. Conservamos los otros cambios del formulario.', { exact: true })
    .waitFor();
  assert.ok((await Event.findById(e.id)).cover.url);
  await page.getByRole('button', { name: 'Publicar evento', exact: true }).click();
  await page.getByText('Estado del evento actualizado.', { exact: true }).waitFor();
  assert.equal((await Event.findById(e.id)).publicationStatus, 'published');
  await Church.updateOne(
    { _id: c.id },
    { $set: { 'location.address': 'Nueva dirección iglesia' } },
  );
  assert.equal((await Event.findById(e.id)).location.address, 'Dirección original');
  await page.getByLabel('Descripción del evento', { exact: true }).fill('Cambio conservado');
  await page.route('**/api/events/' + e.id, (r) =>
    r.request().method() === 'PATCH'
      ? r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Error simulado' } }),
        })
      : r.continue(),
  );
  await page.getByRole('button', { name: 'Guardar evento', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Error simulado' }).waitFor();
  assert.ok(
    await page
      .locator('form .action-feedback')
      .filter({ hasText: 'Error simulado' })
      .last()
      .isVisible(),
  );
  assert.equal(
    await page.getByLabel('Descripción del evento', { exact: true }).inputValue(),
    'Cambio conservado',
  );
  await page.unroute('**/api/events/' + e.id);
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Comunidades vinculadas', exact: true }).click();
  await page.getByLabel('Descripción del evento', { exact: true }).waitFor();
  await save();
  await Event.updateOne({ _id: e.id }, { $inc: { version: 1 } });
  await page.getByLabel('Nombre del evento', { exact: true }).fill('Cambio conflictivo');
  await page.getByRole('button', { name: 'Guardar evento', exact: true }).click();
  await page.getByRole('button', { name: 'Recargar versión actual', exact: true }).waitFor();
  assert.equal(
    await page.getByLabel('Nombre del evento', { exact: true }).inputValue(),
    'Cambio conflictivo',
  );
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Recargar versión actual', exact: true }).click();
  await page.getByLabel('Nombre del evento', { exact: true }).fill('Jornada editada');
  await save();
  await page.getByRole('button', { name: 'Cancelar evento', exact: true }).click();
  await page
    .getByLabel('Motivo público de cancelación', { exact: true })
    .fill('Suspendido por lluvia.');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Confirmar cancelación', exact: true }).click();
  await page
    .getByText('Evento cancelado. El motivo queda visible si el evento está publicado.', {
      exact: true,
    })
    .waitFor();
  e = await Event.findById(e.id);
  assert.equal(e.eventStatus, 'cancelled');
  assert.equal(e.publicationStatus, 'published');
  assert.equal(
    (
      await request(server)
        .get('/api/events/' + e.id)
        .expect(200)
    ).body.data.cancellationReason,
    'Suspendido por lluvia.',
  );
  await page.screenshot({ path: path.join(output, 'events-admin-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'events-admin-mobile.png'), fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Archivar evento', exact: true }).click();
  await page.getByText('Estado del evento actualizado.', { exact: true }).waitFor();
  assert.equal((await Event.findById(e.id)).publicationStatus, 'archived');
  await page.getByRole('button', { name: 'Eventos', exact: true }).click();
  await page.getByLabel('Buscar evento', { exact: true }).fill('Jornada editada');
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await page.getByRole('button', { name: 'Administrar Jornada editada', exact: true }).waitFor();
  await logout();
  await login('admin');
  await enter(other.identification.name);
  await page.getByRole('button', { name: 'Crear evento', exact: true }).click();
  await fill('Evento del admin');
  await save();
  await page.getByRole('button', { name: 'Publicar evento', exact: true }).click();
  await page.getByText('Estado del evento actualizado.', { exact: true }).waitFor();
  await page
    .getByLabel('Descripción del evento', { exact: true })
    .fill('Editado por administrador');
  await save();
  await page.getByRole('button', { name: 'Cancelar evento', exact: true }).click();
  await page
    .getByLabel('Motivo público de cancelación', { exact: true })
    .fill('Cambio de organización.');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Confirmar cancelación', exact: true }).click();
  await page
    .getByText('Evento cancelado. El motivo queda visible si el evento está publicado.', {
      exact: true,
    })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'EVENT UI OK: admin, representante, borrador, portada, publicación, snapshot de dirección, error, conflicto, cancelación pública, archivo, búsqueda y móvil.',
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
