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
let mongo, server, vite, browser, debugPage;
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
  const app = createApp({
    requireVerifiedEmail: false,
    verificationPaused: true,
    jwtSecret: 'web-test-only-secret-longer-than-32-characters',
    corsOrigins: [],
    enableTestUi: false,
    cloudinary: { cloudName: 'test-cloud', apiKey: 'key', apiSecret: 'secret' },
  });
  app.locals.mediaFetch = async (url, options) => ({
    ok: true,
    json: async () => ({
      public_id: options.body.get('public_id'),
      secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/photo.webp',
    }),
  });
  server = app.listen(0, '127.0.0.1');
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
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage(),
    errors = [];
  debugPage = page;
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('PAGE_ERROR', e.message);
  });
  page.setDefaultTimeout(12000);

  const request = backend('supertest'),
    Church = backend('./src/models/church.model');
  async function account(email, role) {
    await request(server)
      .post('/api/auth/register')
      .send({ email, password: 'Test-admin-password-123' })
      .expect(201);
    const u = await User.findOneAndUpdate(
      { email },
      { $set: { role, 'onboarding.status': 'completed' } },
      { returnDocument: 'after' },
    );
    return u;
  }
  const admin = await account('admin-web@example.test', 'admin'),
    rep = await account('rep-web@example.test', 'representative');
  await account('plain-web@example.test', 'user');
  await account('manage-target@example.test', 'user');
  await account('promote-web@example.test', 'user');
  async function login(email) {
    await page.goto(url + '/#/login');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('Test-admin-password-123');
    await page.getByRole('button', { name: 'Iniciar sesión', exact: false }).click();
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).waitFor();
  }
  await login(admin.email);
  await page.getByRole('link', { name: 'Administración', exact: true }).click();
  await page.getByRole('heading', { name: 'Administrar comunidades' }).waitFor();
  await page
    .getByRole('navigation', { name: 'Áreas de administración' })
    .getByRole('link', { name: 'Usuarios', exact: true })
    .click();
  await page.getByRole('heading', { name: 'Administrar usuarios' }).waitFor();
  await page.getByLabel('Nombre o correo', { exact: true }).fill('manage-target@example.test');
  await page.getByRole('button', { name: 'Buscar usuarios', exact: true }).click();
  await page.getByText('1 usuarios encontrados', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Editar usuario manage-target@example.test' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Cuenta administrada');
  await page.getByLabel('Cargo', { exact: true }).fill('Encargado');
  await page.getByLabel('Rol de la cuenta', { exact: true }).selectOption('representative');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Guardar usuario', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Usuario actualizado.' }).waitFor();
  assert.equal(
    (await User.findOne({ email: 'manage-target@example.test' })).role,
    'representative',
  );
  await page.getByRole('checkbox', { name: 'Cuenta activa', exact: true }).uncheck();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Guardar usuario', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Usuario actualizado.' }).waitFor();
  assert.equal((await User.findOne({ email: 'manage-target@example.test' })).active, false);
  await page.screenshot({
    path: path.join(output, '11-user-management-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(output, '12-user-management-mobile.png'),
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole('navigation', { name: 'Áreas de administración' })
    .getByRole('link', { name: 'Comunidades', exact: true })
    .click();
  await page.getByRole('heading', { name: 'Administrar comunidades' }).waitFor();

  await page.getByRole('button', { name: 'Crear iglesia', exact: true }).click();
  await page.getByLabel('Nombre de la iglesia *', { exact: true }).fill('Comunidad administrada');
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Completa el nombre' }).waitFor();
  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await page.getByRole('button', { name: 'Ubicación', exact: true }).click();
  await page.getByLabel('Comuna *', { exact: true }).fill('Providencia');
  await page.getByLabel('Dirección', { exact: true }).fill('Dirección institucional de prueba');
  await page
    .getByLabel('Accesibilidad para personas con movilidad reducida', { exact: true })
    .selectOption('partial');
  await page.getByLabel('Estacionamiento', { exact: true }).selectOption('nearby');
  await page.getByText('Coordenadas verificadas (opcional)', { exact: true }).click();
  await page.getByLabel('Longitud de la iglesia', { exact: true }).fill('-70.62');
  await page.getByLabel('Latitud de la iglesia', { exact: true }).fill('-33.43');
  await page.getByRole('button', { name: 'Identidad cristiana', exact: true }).click();
  await page.getByLabel('Rama', { exact: true }).fill('Protestante');
  await page.getByLabel('Denominación', { exact: true }).fill('Bautista');
  await page.getByRole('button', { name: 'Doctrina', exact: true }).click();
  await page.getByLabel('Postura soteriológica', { exact: true }).fill('Calvinismo');
  await page
    .getByRole('checkbox', {
      name: 'Ocultar del perfil público: Postura soteriológica',
      exact: true,
    })
    .check();
  await page
    .getByLabel('Declaración oficial de creencias y valores', { exact: true })
    .fill('Declaración institucional para la prueba.');
  await page.getByRole('button', { name: 'Reuniones', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Grupo pequeño / célula', exact: true }).check();
  await page.getByRole('button', { name: 'Añadir reunión', exact: true }).click();
  await page.getByLabel('Tipo de reunión *', { exact: true }).fill('Culto principal');
  await page.getByLabel('Día', { exact: true }).selectOption('Domingo');
  await page.getByLabel('Hora', { exact: true }).fill('11:00');
  await page
    .getByLabel('Indicaciones y variaciones del horario', { exact: true })
    .fill('Primer domingo del mes');
  await page.getByRole('button', { name: 'Comunidad', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Góspel', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Himnodia Clásica', exact: true }).check();
  await page.getByLabel('Estilo cultural', { exact: true }).selectOption('Estilo Moderado');
  await page
    .getByRole('checkbox', { name: 'Ocultar del perfil público: Estilos musicales', exact: true })
    .check();
  await page
    .getByRole('checkbox', { name: 'Ocultar del perfil público: Estilo cultural', exact: true })
    .check();
  await page.getByRole('button', { name: 'Vista previa del perfil', exact: true }).click();
  assert.equal(await page.locator('.church-edit-form').isVisible(), false);
  if (await page.locator('.preview-panel').getByText('Vida de comunidad', { exact: true }).count())
    await page.locator('.preview-panel').getByText('Vida de comunidad', { exact: true }).click();
  assert.equal(
    await page
      .locator('.preview-panel')
      .getByRole('heading', { name: 'Estilos musicales', exact: true })
      .count(),
    0,
  );
  assert.equal(
    await page
      .locator('.preview-panel')
      .getByText(/Estilo Moderado/)
      .count(),
    0,
  );
  await page.getByRole('button', { name: 'Cerrar vista previa', exact: true }).click();
  assert.equal(await page.locator('.church-edit-form').isVisible(), true);
  assert.equal(
    await page.getByLabel('Estilo cultural', { exact: true }).inputValue(),
    'Estilo Moderado',
  );
  await page.getByRole('button', { name: 'Liderazgo y contacto', exact: true }).click();
  await page
    .getByLabel('Nombre de autoridad principal', { exact: true })
    .fill('Responsable de prueba');
  await page.getByLabel('Cargo de autoridad principal', { exact: true }).fill('Pastor');
  await page.getByLabel('Correo institucional', { exact: true }).fill('privado@example.test');
  await page
    .getByRole('checkbox', {
      name: 'Ocultar del perfil público: Correo institucional',
      exact: true,
    })
    .check();
  await page.getByRole('button', { name: 'Primera visita', exact: true }).click();
  await page
    .getByLabel('Acompañamiento a personas nuevas', { exact: true })
    .selectOption('partial');
  await page.getByRole('button', { name: 'Validación y multimedia', exact: true }).click();
  await page
    .getByLabel('Fuente de la información', { exact: true })
    .fill('Declaración institucional');
  await page.getByRole('checkbox', { name: 'Autorización para uso informativo' }).check();
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Ficha guardada' })
    .waitFor()
    .catch(async (e) => {
      console.log(await page.locator('main').innerText());
      throw e;
    });
  let c = await Church.findOne({ 'identification.name': 'Comunidad administrada' }).lean();
  assert.deepEqual(c.meetingTypes, ['Grupo pequeño / célula']);
  assert.equal(c.privateFields.email, true);
  assert.equal(c.contact.email, 'privado@example.test');
  assert.equal(c.location.accessibilityLevel, 'partial');
  assert.equal(c.location.accessibility, undefined);
  assert.equal(c.firstVisit.welcomeSupport, 'partial');
  assert.equal(c.meetings[0].frequencyNotes, 'Primer domingo del mes');
  if (
    (await page.locator('.admin-control-fold').count()) &&
    !(await page.locator('.admin-control-fold').evaluate((el) => el.open))
  )
    await page.locator('.admin-control-fold>summary').click();
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.equal((await Church.findById(c._id)).metadata.dataStatus, 'published');
  const publicChurch = (
    await request(server)
      .get('/api/churches/' + c._id)
      .expect(200)
  ).body.data;
  assert.equal(publicChurch.contact.email, undefined);
  assert.equal(publicChurch.doctrine.soteriology, undefined);
  assert.deepEqual(publicChurch.meetingTypes, ['Grupo pequeño / célula']);
  await page.getByLabel('Correo de la cuenta', { exact: true }).fill('no-account@example.test');
  await page.getByRole('button', { name: 'Consultar cuenta', exact: true }).click();
  await page.getByText('No existe una cuenta con ese correo.', { exact: true }).waitFor();
  await page.getByLabel('Correo de la cuenta', { exact: true }).fill('promote-web@example.test');
  await page.getByRole('button', { name: 'Consultar cuenta', exact: true }).click();
  await page.getByRole('button', { name: 'Ascender a representante', exact: true }).click();
  await page.getByText('Esta cuenta ya es representante.', { exact: true }).waitFor();
  assert.equal((await User.findOne({ email: 'promote-web@example.test' })).role, 'representative');
  await page.getByLabel('Representante existente', { exact: true }).selectOption(rep.id);
  await page.getByRole('button', { name: 'Añadir a asignación', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar asignaciones', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.ok((await Church.findById(c._id)).representatives.some((x) => x.equals(rep._id)));
  app.locals.config.requireVerifiedEmail = true;
  app.locals.config.mail = {
    key: 'test-only',
    from: 'test@example.test',
    appUrl: 'https://example.test',
  };
  app.locals.mailFetch = async () => ({ ok: true });
  await page
    .getByLabel('Nombre del nuevo representante', { exact: true })
    .fill('Representante creado desde panel');
  await page
    .getByLabel('Correo del nuevo representante', { exact: true })
    .fill('created-panel@example.test');
  await page
    .getByLabel('Cargo del nuevo representante', { exact: true })
    .fill('Encargado de jóvenes');
  await page.getByLabel('Contraseña provisional (opcional)', { exact: true }).fill('Panel123');
  await page.getByRole('button', { name: 'Crear representante', exact: true }).click();
  await page.getByText('Cuenta del representante', { exact: true }).waitFor();
  const createdRep = await User.findOne({ email: 'created-panel@example.test' }).lean();
  assert.equal(createdRep.invitationPending, false);
  assert.equal(createdRep.role, 'representative');
  assert.equal(createdRep.position, 'Encargado de jóvenes');
  await page.getByRole('button', { name: 'Guardar asignaciones', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.ok((await Church.findById(c._id)).representatives.some((x) => x.equals(createdRep._id)));
  await page.getByRole('button', { name: 'Identificación', exact: true }).click();
  await page.getByLabel('Descripción', { exact: true }).fill('Edición pendiente conservada');
  await Church.updateOne({ _id: c._id }, { $inc: { 'metadata.version': 1 } });
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'otra sesión' }).waitFor();
  assert.equal(
    await page.getByLabel('Descripción', { exact: true }).inputValue(),
    'Edición pendiente conservada',
  );
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Recargar ficha actual' }).click();
  await page.getByLabel('Descripción', { exact: true }).fill('Actualización autorizada');
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Ficha guardada' })
    .waitFor()
    .catch(async (e) => {
      console.log(await page.locator('main').innerText());
      throw e;
    });
  await page.screenshot({ path: path.join(output, '08-admin-editor-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'Dar de baja', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar baja', exact: true }).click();
  await page.getByRole('heading', { name: 'Administrar comunidades' }).waitFor();
  await page.getByLabel('Estado', { exact: true }).selectOption('inactive');
  await page.getByRole('button', { name: 'Buscar comunidades', exact: true }).click();
  await page.getByRole('button', { name: 'Administrar Comunidad administrada' }).click();
  await page.locator('.admin-control-fold>summary').click();
  await page.getByRole('button', { name: 'Restaurar como borrador' }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.equal((await Church.findById(c._id)).active, true);
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(rep.email);
  await page.getByRole('link', { name: 'Administración', exact: true }).click();
  await page.getByRole('heading', { name: 'Mis comunidades' }).waitFor();
  await page.getByText('1 comunidad administrable', { exact: true }).waitFor();
  assert.equal(await page.locator('.manage-filter-fold').evaluate((el) => el.open), false);
  await page.locator('.manage-filter-fold>summary').focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.getByLabel('Publicación', { exact: true }).isVisible());
  assert.equal(
    await page.getByLabel('Publicación', { exact: true }).locator('option').first().textContent(),
    'Todos los estados de publicación',
  );
  await page.locator('.manage-filter-fold>summary').press('Enter');
  assert.equal(
    await page
      .getByRole('navigation', { name: 'Áreas de administración' })
      .getByRole('link', { name: 'Usuarios', exact: true })
      .count(),
    0,
  );
  assert.equal(await page.getByRole('button', { name: 'Crear iglesia', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Administrar Comunidad administrada' }).click();
  await page.getByRole('button', { name: 'Comunidad', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Voluntariado', exact: true }).check();
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Ficha guardada' })
    .waitFor()
    .catch(async (e) => {
      console.log(await page.locator('main').innerText());
      throw e;
    });
  assert.equal(await page.getByRole('button', { name: 'Dar de baja', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Validación y multimedia', exact: true }).click();
  await page.route('https://res.cloudinary.com/**', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6sAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
  await page.getByLabel('Seleccionar foto', { exact: true }).setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByLabel('Zoom', { exact: true }).fill('2');
  await page.screenshot({ path: path.join(output, '10-crop-desktop.png'), fullPage: true });
  await page.getByLabel('Presentación de la nueva foto', { exact: true }).selectOption('meetings');
  await page.getByRole('button', { name: 'Subir foto recortada', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Foto guardada en la nube' }).waitFor();
  assert.equal((await Church.findById(c._id)).media[0].category, 'meetings');
  assert.ok((await Church.findById(c._id)).media.some((x) => x.url.includes('res.cloudinary.com')));
  await page.getByLabel('Fuente de la información', { exact: true }).fill('Cambio sin guardar');
  assert.equal(await page.getByLabel('Seleccionar foto', { exact: true }).isDisabled(), false);
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Ficha guardada' }).waitFor();
  await page.getByLabel('Presentación del recurso', { exact: true }).selectOption('activities');
  await page.getByLabel('Posición horizontal', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Ficha guardada' }).waitFor();
  assert.equal((await Church.findById(c._id)).media.find((x) => x.type === 'image').focalX, 25);
  assert.equal((await Church.findById(c._id)).media[0].category, 'activities');
  await page.getByRole('button', { name: 'Vista previa del perfil', exact: true }).click();
  await page.getByText('Vista previa privada de tus cambios', { exact: false }).waitFor();
  assert.equal(await page.locator('.preview-panel .community-cover').count(), 1);
  await page.getByRole('button', { name: 'Cerrar vista previa', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir enlace externo', exact: true }).click();
  await page
    .getByLabel('URL', { exact: true })
    .last()
    .fill('https://res.cloudinary.com/test-cloud/image/upload/second.webp');
  await page
    .getByRole('button', { name: 'Arrastrar recurso 1', exact: true })
    .scrollIntoViewIfNeeded();
  const a = await page
      .getByRole('button', { name: 'Arrastrar recurso 1', exact: true })
      .boundingBox(),
    b = await page.getByRole('button', { name: 'Arrastrar recurso 2', exact: true }).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.ok(
    (await page.getByLabel('URL', { exact: true }).first().inputValue()).includes('second.webp'),
  );
  await page.getByRole('button', { name: 'Eliminar recurso 1', exact: true }).click();
  assert.equal(await page.getByLabel('URL', { exact: true }).count(), 1);
  await page.getByLabel('Fuente de la información', { exact: true }).fill('Conservar pendiente');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Eliminar recurso 1', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Recurso eliminado' }).waitFor();
  assert.equal((await Church.findById(c._id)).media.length, 0);
  assert.equal(
    await page.getByLabel('Fuente de la información', { exact: true }).inputValue(),
    'Conservar pendiente',
  );
  await page.getByLabel('Seleccionar foto', { exact: true }).setInputFiles({
    name: 'discard.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'Descartar foto seleccionada', exact: true }).click();
  assert.equal(await page.getByRole('region', { name: 'Editor de recorte' }).count(), 0);
  assert.equal((await Church.findById(c._id)).media.length, 0);

  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Ficha guardada' }).waitFor();
  // Ficha antigua: persona guardada sin UUID. Abrirla debe permitir subir sin Guardar ficha.
  await Church.updateOne({ _id: c._id }, { $unset: { 'leadership.mainLeader.id': '' } });
  await page.reload();
  await page.getByRole('button', { name: 'Administrar Comunidad administrada' }).click();
  await page.getByRole('button', { name: 'Validación y multimedia', exact: true }).click();
  assert.deepEqual(Array.from((await Church.findById(c._id)).community.musicalStyles), [
    'Góspel',
    'Himnodia Clásica',
  ]);
  const repairedLeader = (await Church.findById(c._id)).leadership.mainLeader.id;
  assert.ok(repairedLeader);
  await page
    .getByLabel('Presentación de la nueva foto', { exact: true })
    .selectOption('representatives');
  await page.getByLabel('Representante de la foto', { exact: true }).selectOption({ index: 1 });
  assert.equal(
    await page.getByLabel('Marco de la nueva foto', { exact: true }).inputValue(),
    'circle',
  );
  await page.getByLabel('Seleccionar foto', { exact: true }).setInputFiles({
    name: 'portrait.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  assert.equal(await page.locator('.crop-stage canvas').getAttribute('height'), '600');
  await page.getByRole('button', { name: 'Subir foto recortada', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Foto guardada en la nube' }).waitFor();
  const portrait = (await Church.findById(c._id)).media[0];
  assert.equal(portrait.frame, 'circle');
  assert.equal(portrait.leaderId, repairedLeader);
  if (
    (await page.locator('.admin-control-fold').count()) &&
    !(await page.locator('.admin-control-fold').evaluate((el) => el.open))
  )
    await page.locator('.admin-control-fold>summary').click();
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.equal((await Church.findById(c._id)).metadata.dataStatus, 'published');
  await page.getByRole('button', { name: 'Pasar a borrador', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Administración actualizada' }).waitFor();
  assert.equal((await Church.findById(c._id)).metadata.dataStatus, 'draft');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(output, '09-representative-mobile.png'),
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login('plain-web@example.test');
  assert.equal(await page.getByRole('link', { name: 'Administración', exact: true }).count(), 0);
  await page.goto(url + '/#/administracion');
  await page.getByRole('heading', { name: 'Acceso restringido' }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'ADMIN OK: crear, validación, campos Forms, publicar, asignar, conflicto conservado, baja/restauración, representante, acceso restringido y móvil.',
  );
}

main()
  .catch(async (e) => {
    if (debugPage) console.error((await debugPage.locator('body').innerText()).slice(-3500));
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
