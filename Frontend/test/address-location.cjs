const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  backend = createRequire(path.resolve(__dirname, '../../Backend/package.json'));
const { chromium } = backend('playwright'),
  { MongoMemoryServer } = backend('mongodb-memory-server'),
  { connectDB, disconnectDB } = backend('./src/config/db'),
  { createApp } = backend('./src/app'),
  request = backend('supertest'),
  User = backend('./src/models/user.model');
let mongo,
  server,
  vite,
  browser,
  found = true;
async function main() {
  mongo = await MongoMemoryServer.create({
    binary: {
      version: '8.0.12',
      downloadDir: path.resolve(__dirname, '../../Backend/.cache/mongodb'),
    },
  });
  await connectDB(mongo.getUri('address_web_isolated'));
  server = createApp({
    requireVerifiedEmail: false,
    jwtSecret: 'isolated-web-address-secret-longer-than-32-characters',
    corsOrigins: [],
    enableTestUi: false,
    geocoding: {
      apiKey: 'test-only',
      fetch: async () =>
        new Response(
          JSON.stringify({
            results: found
              ? [
                  {
                    lat: -33.45,
                    lon: -70.65,
                    city: 'Santiago',
                    country_code: 'cl',
                    street: 'Calle Prueba',
                    housenumber: '123',
                    formatted: 'Calle Prueba 123, Santiago',
                    result_type: 'building',
                    rank: { confidence: 1 },
                  },
                ]
              : [],
          }),
        ),
    },
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  await request(server)
    .post('/api/auth/register')
    .send({ email: 'webaddress@example.test', password: 'Test-pass-123' })
    .expect(201);
  await User.updateOne(
    { email: 'webaddress@example.test' },
    { $set: { 'onboarding.status': 'completed' } },
  );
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
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(url + '/#/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('webaddress@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-pass-123');
  await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
  await page.waitForURL('**/#/descubrir');
  await page.evaluate(
    () => (navigator.geolocation.getCurrentPosition = (_ok, fail) => fail({ code: 1 })),
  );
  await page.goto(url + '/#/configuracion');
  await page.getByRole('button', { name: 'Tu ubicación', exact: true }).click();
  await page.getByLabel('Comuna de interés', { exact: true }).fill('Santiago');
  await page.getByLabel('Dirección (opcional)', { exact: true }).fill('Calle Prueba 123');
  assert.equal(await page.getByLabel('Buscar cerca de', { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole('button', { name: 'Comprobar dirección', exact: true }).count(),
    0,
  );
  await page.getByLabel('Activar ubicación', { exact: true }).check();
  await page
    .getByLabel('Preferir mi dirección en lugar de mi ubicación actual', { exact: true })
    .check();
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.getByText('Todo guardado', { exact: true }).waitFor();
  const saved = await User.findOne({ email: 'webaddress@example.test' });
  assert.equal(saved.searchContext.locationSource, 'address');
  assert.equal(saved.searchContext.addressPoint.lat, -33.45);
  assert.equal(saved.preferences.location?.lat, undefined);
  await page.reload();
  await page.getByRole('button', { name: 'Tu ubicación', exact: true }).click();
  assert.equal(
    await page
      .getByLabel('Preferir mi dirección en lugar de mi ubicación actual', { exact: true })
      .isChecked(),
    true,
  );
  found = false;
  await page.getByLabel('Dirección (opcional)', { exact: true }).fill('Otra calle 999');
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.getByText(/No pudimos confirmar tu dirección/).waitFor();
  assert.equal(
    await page.getByLabel('Dirección (opcional)', { exact: true }).inputValue(),
    'Otra calle 999',
  );
  assert.equal(
    (await User.findOne({ email: 'webaddress@example.test' })).searchContext.addressPoint.lat,
    -33.45,
  );
  await page.getByLabel('Dirección (opcional)', { exact: true }).fill('');
  await page.getByLabel('Activar ubicación', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.getByText('Todo guardado', { exact: true }).waitFor();
  assert.equal(
    (await User.findOne({ email: 'webaddress@example.test' })).searchContext.locationSource,
    'none',
  );
  await page.evaluate(
    () =>
      (navigator.geolocation.getCurrentPosition = (ok) =>
        ok({ coords: { latitude: -33.44, longitude: -70.66 } })),
  );
  await page.getByLabel('Activar ubicación', { exact: true }).check();
  assert.equal(
    await page
      .getByLabel('Preferir mi dirección en lugar de mi ubicación actual', { exact: true })
      .isChecked(),
    false,
  );
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.getByText('Todo guardado', { exact: true }).waitFor();
  assert.equal(
    (await User.findOne({ email: 'webaddress@example.test' })).searchContext.locationSource,
    'device',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(
    'Dirección al guardar sin GPS, errores conservan respuestas, dispositivo, persistencia y móvil: OK',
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
    if (server) await new Promise((r) => server.close(r));
    await disconnectDB();
    if (mongo) await mongo.stop();
  });
