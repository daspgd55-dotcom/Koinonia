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
    geocoding: {
      apiKey: 'test-only',
      fetch: async (url) =>
        new Response(
          JSON.stringify({
            results: [
              {
                lat: -33.457,
                lon: -70.654,
                city: new URL(url).searchParams.get('text').split(', ')[1],
                country_code: 'cl',
                street: 'Referencia privada de prueba',
                housenumber: '123',
                result_type: 'building',
                rank: { confidence: 1 },
              },
            ],
          }),
        ),
    },
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    define: { __LOCAL_DESCRIPTION_SEARCH__: 'false' },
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
  async function expand(title) {
    const group = page
      .locator('.preference-group')
      .filter({ has: page.locator('summary strong', { hasText: title }) });
    if (!(await group.evaluate((e) => e.open))) await group.locator('summary').click();
  }
  await page.goto(url);
  await page.getByRole('link', { name: 'Crear una cuenta' }).waitFor();
  await page.screenshot({ path: path.join(output, 'audit-home-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'audit-home-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  if (!(await page.getByRole('link', { name: 'Crear cuenta', exact: true }).isVisible()))
    await page.getByRole('button', { name: 'Menú', exact: false }).click();
  await page.getByRole('link', { name: 'Crear cuenta', exact: true }).click();
  assert.equal(
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?', exact: true }).count(),
    0,
  );
  await page.locator('input[name="name"]').fill('María');
  await page.screenshot({ path: path.join(output, 'audit-auth.png'), fullPage: true });
  await page.getByLabel('Correo electrónico', { exact: true }).fill('journey@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-web-password-123');
  await page.getByLabel('Nombre de usuario', { exact: false }).fill('journey_user_0');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await page.getByRole('heading', { name: 'Cada búsqueda tiene un comienzo.' }).waitFor();
  assert.equal(await page.locator('select:visible').count(), 0);
  assert.equal(await page.getByRole('checkbox', { name: /restricción/ }).count(), 0);
  await page.getByRole('button', { name: 'Solo creyente en Dios', exact: true }).click();
  await page.getByRole('button', { name: 'Encontrar una comunidad' }).click();
  await page.route('**/api/users/me', (r) =>
    r.request().method() === 'PATCH' ? r.abort('failed') : r.continue(),
  );
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('alert').filter({ hasText: 'No pudimos conectar' }).waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Encontrar una comunidad' })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.unroute('**/api/users/me');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('heading', { name: '¿Con qué rama te identificas?' }).waitFor();
  await page.getByRole('button', { name: 'Católica', exact: false }).click();
  assert.equal(await page.getByRole('button', { name: 'Metodista' }).count(), 0);
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('heading', { name: 'Una comunidad cerca de tu vida.' }).waitFor();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Protestante' }).click();
  await page.getByRole('button', { name: 'Metodista' }).click();
  await page.getByRole('button', { name: 'Asamblea de Dios' }).waitFor();
  await page.screenshot({
    path: path.join(output, '01-denominations-desktop.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Guardar y completar después' }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('link', { name: 'Continuar encuesta' }).waitFor();
  let user = await User.findOne({ email: 'journey@example.test' }).lean();
  assert.equal(user.onboarding.status, 'skipped');
  assert.equal(user.onboarding.version, 3);
  assert.equal(user.criterionModes.denominations, 'preferred');
  if (!(await page.getByRole('button', { name: 'Cerrar sesión' }).isVisible()))
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByRole('link', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByLabel('Correo electrónico o nombre de usuario', { exact: true }).fill('journey@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-web-password-123');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('heading', { name: 'Comunidades para conocer', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Continuar encuesta' }).click();
  await page.getByRole('heading', { name: '¿Con qué rama te identificas?' }).waitFor();
  assert.equal(
    await page.getByRole('button', { name: 'Metodista' }).getAttribute('aria-pressed'),
    'true',
  );
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('heading', { name: 'Una comunidad cerca de tu vida.' }).waitFor();
  assert.equal(await page.getByLabel('Latitud', { exact: true }).count(), 0);
  assert.equal(await page.getByLabel('Longitud', { exact: true }).count(), 0);
  await page.getByLabel('Comuna de interés', { exact: true }).fill('Providencia');
  await page
    .getByRole('textbox', { name: 'Dirección (opcional)', exact: true })
    .fill('Referencia privada de prueba 123');
  await page.getByRole('slider', { name: 'Distancia que te acomoda' }).fill('17');
  await page.reload();
  await page.getByRole('heading', { name: 'Una comunidad cerca de tu vida.' }).waitFor();
  assert.equal(
    await page.getByRole('textbox', { name: 'Dirección (opcional)', exact: true }).inputValue(),
    'Referencia privada de prueba 123',
  );
  assert.equal(
    await page.getByRole('slider', { name: 'Distancia que te acomoda' }).inputValue(),
    '17',
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success, error) => error({ code: 1 }) },
    }),
  );
  await page.getByRole('checkbox', { name: 'Activar ubicación' }).click();
  await page.getByRole('alert').filter({ hasText: 'Permiso de ubicación denegado' }).waitFor();
  assert.equal(await page.getByRole('checkbox', { name: 'Activar ubicación' }).isChecked(), false);
  await page.getByRole('button', { name: 'Continuar solo con mi comuna' }).click();
  await page.getByText('Comuna de búsqueda: Providencia.').waitFor();
  await page.getByRole('checkbox', { name: 'Activar ubicación' }).click();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success) =>
          success({ coords: { latitude: -33.45678, longitude: -70.65432 } }),
      },
    }),
  );
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByText('Buscaremos hasta 17 km desde la ubicación de tu dispositivo.', { exact: false }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, '02-location-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: '¡Empecemos!' }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('heading', { name: 'Comunidades para conocer', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('link', { name: 'Configurar perfil', exact: true }).click();
  await page.getByRole('heading', { name: 'Mi perfil', exact: true }).waitFor();
  user = await User.findById(user._id).lean();
  assert.equal(user.onboarding.lastStep, 3);
  assert.equal(user.searchContext.address, 'Referencia privada de prueba 123');
  assert.equal(user.preferences.radiusKm, 17);
  assert.equal(user.preferences.location.lat, -33.457);
  assert.equal(user.criterionModes.radiusKm, 'preferred');
  assert.equal(user.searchContext.goal, 'join');
  assert.equal(user.searchContext.spiritualIdentity, 'believer');
  assert.equal(await page.getByText('-33.457', { exact: false }).count(), 0);
  assert.equal(await page.getByLabel('Nombre público', { exact: true }).count(), 0);
  await page
    .getByRole('region', { name: 'Cuenta y seguridad' })
    .getByText('journey@example.test', { exact: true })
    .waitFor();
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  assert.equal(await page.getByLabel('Correo electrónico', { exact: true }).count(), 0);
  await User.create({
    email: 'username-owner@example.test',
    password: 'Test-web-password-123',
    username: 'ocupado',
  });
  await page.getByLabel('Nombre público', { exact: true }).fill('María Comunidad');
  await page.getByLabel('Nombre de usuario', { exact: true }).fill('ocupado');
  await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'Ese nombre de usuario ya está en uso' })
    .waitFor();
  assert.equal(
    await page.getByLabel('Nombre público', { exact: true }).inputValue(),
    'María Comunidad',
  );
  await page.getByLabel('Nombre de usuario', { exact: true }).fill('Maria_Comunidad');
  await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Perfil actualizado.' }).waitFor();
  const identity = await User.findById(user._id).lean();
  assert.equal(identity.name, 'María Comunidad');
  assert.equal(identity.username, 'maria_comunidad');
  assert.equal(identity.preferences.radiusKm, 17);
  await page.getByRole('heading', { name: 'Cuenta y seguridad', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Avanzado', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: path.join(output, 'audit-profile.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: path.join(output, 'audit-profile-desktop.png'), fullPage: true });
  await page
    .getByRole('navigation', { name: 'Apartados de mi perfil' })
    .getByRole('button', { name: 'Cuenta y seguridad', exact: true })
    .click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'profile-account');
  await page.getByRole('button', { name: 'Editar Tu ubicación', exact: true }).click();
  await page.getByLabel('Comuna de interés', { exact: true }).fill('Cambio sin guardar');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Cambios locales de preferencias descartados.' })
    .waitFor();
  assert.equal(
    await page.getByRole('button', { name: 'Descartar cambios', exact: true }).count(),
    0,
  );
  assert.equal((await User.findById(user._id)).preferences.commune, 'Providencia');

  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('link', { name: 'Configurar perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Editar preferencias', exact: true }).click();
  await page.getByRole('heading', { name: 'Preferencias de búsqueda', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Identidad e intereses', exact: true }).click();
  await expand('Actividades y ministerios');
  await page.getByRole('button', { name: 'Confraternidades' }).click();
  await page.getByRole('button', { name: 'Obras Audiovisuales' }).waitFor();
  await page.getByRole('button', { name: 'Música / alabanza' }).click();
  await page
    .getByRole('checkbox', { name: 'Usar como restricción: Actividades', exact: true })
    .check();
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('status').filter({ hasText: 'Configuración guardada.' }).waitFor();
  user = await User.findById(user._id).lean();
  assert.equal(user.criterionModes.activities, 'required');
  assert.deepEqual(user.preferences.activities, ['Confraternidades']);
  assert.equal(user.onboarding.lastStep, 3);
  await page
    .getByRole('checkbox', { name: 'Usar como restricción: Actividades', exact: true })
    .uncheck();
  await page.getByRole('button', { name: 'Tu tradición', exact: true }).click();
  await expand('Creencias y prácticas');
  await page.getByRole('button', { name: 'Prácticas carismáticas' }).click();
  await page.getByRole('button', { name: 'Eucaristía' }).waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: path.join(output, '03-settings-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('status').filter({ hasText: 'Configuración guardada.' }).waitFor();
  user = await User.findById(user._id).lean();
  assert.equal(user.criterionModes.activities, 'preferred');
  await page.getByRole('button', { name: 'Identidad e intereses', exact: true }).click();
  await page.getByRole('button', { name: 'Explorar sin decidir todavía' }).click();
  await User.updateOne(
    { _id: user._id },
    { $inc: { profileRevision: 1 }, $set: { 'searchContext.firstVisitPreference': 'welcome' } },
  );
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('button', { name: 'Recargar y conservar mis ediciones' }).click();
  await page.getByRole('status').filter({ hasText: 'Cargamos los cambios recientes' }).waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Explorar sin decidir todavía' })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('status').filter({ hasText: 'Configuración guardada.' }).waitFor();
  user = await User.findById(user._id).lean();
  assert.equal(user.searchContext.goal, 'explore');
  assert.equal(user.searchContext.firstVisitPreference, 'welcome');
  await page.getByRole('button', { name: 'Tu ubicación', exact: true }).click();
  await page.getByLabel('Comuna de interés', { exact: true }).fill('Ñuñoa');
  await page.route('**/api/users/me', (r) =>
    r.request().method() === 'PATCH'
      ? r.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Sesión expirada' } }),
        })
      : r.continue(),
  );
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('heading', { name: 'Inicia sesión', exact: true }).waitFor();
  await page.unroute('**/api/users/me');
  await page.getByLabel('Correo electrónico o nombre de usuario', { exact: true }).fill('journey@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-web-password-123');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('heading', { name: 'Comunidades para conocer', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('link', { name: 'Configurar perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Editar Tu ubicación', exact: true }).click();
  assert.equal(await page.getByLabel('Comuna de interés', { exact: true }).inputValue(), 'Ñuñoa');
  await page.getByRole('checkbox', { name: 'Activar ubicación' }).uncheck();
  await expand('Distancia y días');
  await page
    .getByRole('checkbox', { name: 'Usar como restricción: Distancia que te acomoda' })
    .check();
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('alert').filter({ hasText: 'Confirma tu dirección' }).waitFor();
  await page
    .getByRole('checkbox', { name: 'Usar como restricción: Distancia que te acomoda' })
    .uncheck();
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('status').filter({ hasText: 'Configuración guardada.' }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, '04-settings-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  // Simula una cuenta de la encuesta anterior y un borrador todavía sin sincronizar.
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        'onboarding.version': 1,
        'onboarding.lastStep': 6,
        'preferences.languages': ['Portugués'],
      },
    },
  );
  await page.evaluate(
    (id) =>
      sessionStorage.setItem(
        'koinonia-draft-' + id,
        JSON.stringify({
          values: { activities: ['Actividad previa personalizada'] },
          states: { activities: 'answered' },
          modes: { activities: 'preferred' },
          dirty: ['activities'],
          revision: 0,
          step: 6,
        }),
      ),
    user._id.toString(),
  );
  await page.reload();
  await page.getByRole('heading', { name: 'Preferencias de búsqueda', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Identidad e intereses', exact: true }).click();
  await expand('Actividades y ministerios');
  assert.equal(
    await page
      .getByRole('button', { name: 'Actividad previa personalizada (guardada)' })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('button', { name: 'Recargar y conservar mis ediciones' }).click();
  await page.getByRole('status').filter({ hasText: 'Cargamos los cambios recientes' }).waitFor();
  await page.getByRole('button', { name: 'Guardar configuración' }).click();
  await page.getByRole('status').filter({ hasText: 'Configuración guardada.' }).waitFor();
  await page.getByRole('button', { name: 'Tu tradición', exact: true }).click();
  await expand('Idiomas');
  assert.equal(
    await page.getByRole('button', { name: 'Portugués (guardada)' }).getAttribute('aria-pressed'),
    'true',
  );
  assert.equal(await page.locator('select:visible').count(), 0);
  assert.equal(
    await page.evaluate(() => JSON.stringify(sessionStorage).includes('Test-web-password-123')),
    false,
  );
  if (!(await page.getByRole('button', { name: 'Cerrar sesión' }).isVisible()))
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  assert.equal(
    await page.evaluate(
      () => Object.keys(sessionStorage).filter((k) => k.startsWith('koinonia-')).length,
    ),
    0,
  );
  if (!(await page.getByRole('link', { name: 'Crear cuenta', exact: true }).isVisible()))
    await page.getByRole('button', { name: 'Menú', exact: false }).click();
  await page.getByRole('link', { name: 'Crear cuenta', exact: true }).click();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('other-web@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-web-password-456');
  await page.getByLabel('Nombre de usuario', { exact: false }).fill('journey_user_1');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await page.getByRole('heading', { name: 'Cada búsqueda tiene un comienzo.' }).waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Explorar sin decidir todavía' })
      .getAttribute('aria-pressed'),
    'false',
  );
  // Las tres fases pueden omitirse mediante sus opciones, sin textos ficticios en los filtros.
  await page.getByRole('button', { name: 'Todavía no lo tengo claro' }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('button', { name: 'Ninguna de las anteriores' }).click();
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  await page.getByRole('button', { name: 'Aún no sé dónde buscar' }).click();
  await page.getByRole('button', { name: '¡Empecemos!' }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('heading', { name: 'Comunidades para conocer', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('link', { name: 'Configurar perfil', exact: true }).click();
  await page.getByRole('heading', { name: 'Mi perfil', exact: true }).waitFor();
  const other = await User.findOne({ email: 'other-web@example.test' }).lean();
  assert.equal(other.answerStates.branches, 'no_preference');
  assert.ok(!other.preferences.branches?.length);
  assert.ok(!other.preferences.radiusKm);
  assert.ok(!other.searchContext?.address);
  assert.equal(await page.locator('.preference-summary').count(), 3);
  await page.getByRole('link', { name: 'Cambiar contraseña', exact: true }).click();
  await page.screenshot({ path: path.join(output, 'audit-account-mobile.png'), fullPage: true });
  await page.getByLabel('Contraseña actual', { exact: true }).fill('Test-web-password-456');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('A-new-password-for-web-123');
  await page
    .getByLabel('Confirmar nueva contraseña', { exact: true })
    .fill('A-new-password-for-web-123');
  await page.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click();
  await page
    .getByText('Contraseña actualizada. Inicia sesión con tu nueva contraseña.', { exact: true })
    .waitFor();
  await page.getByLabel('Correo electrónico o nombre de usuario', { exact: true }).fill('other-web@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('A-new-password-for-web-123');
  await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).waitFor();
  if (!(await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).isVisible()))
    await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await page.goto(url + '/#/login');
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?', exact: true }).click();
  await page.getByRole('heading', { name: 'Recuperar contraseña', exact: true }).waitFor();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('other-web@example.test');
  await page.getByRole('button', { name: 'Enviar enlace de recuperación', exact: true }).click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'recuperación por correo aún no está disponible' })
    .waitFor();
  const runningApp = server.listeners('request')[0];
  let recoveryLink;
  runningApp.locals.config.mail = { key: 'test-key', from: 'test@example.org', appUrl: url };
  runningApp.locals.mailFetch = async (endpoint, opts) => {
    recoveryLink = JSON.parse(opts.body).text.match(/http[^\s]+/)[0];
    return { ok: true };
  };
  await page.getByRole('button', { name: 'Enviar enlace de recuperación', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Si existe una cuenta activa' }).waitFor();
  await page.goto(recoveryLink);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('Reset-web-password-789');
  await page
    .getByLabel('Confirmar nueva contraseña', { exact: true })
    .fill('Reset-web-password-789');
  await page.getByRole('button', { name: 'Guardar nueva contraseña', exact: true }).click();
  await page
    .getByText('Contraseña actualizada. Inicia sesión con tu nueva contraseña.', { exact: true })
    .waitFor();
  await page.getByLabel('Correo electrónico o nombre de usuario', { exact: true }).fill('other-web@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Reset-web-password-789');
  await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
  await page.waitForURL('**/#/descubrir');
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'WEB OK: tres fases, ramas y denominaciones dependientes, omisiones, dirección privada, GPS voluntario (denegado/activado/retirado), deslizador, configuración, casillas, errores, reanudación, legado y móvil.',
  );
  console.log('Capturas: Frontend/.cache/journey');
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
