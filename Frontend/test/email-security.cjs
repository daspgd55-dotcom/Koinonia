const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  b = createRequire(path.resolve(__dirname, '../../Backend/package.json')),
  { chromium } = b('playwright'),
  { MongoMemoryServer } = b('mongodb-memory-server'),
  { connectDB, disconnectDB } = b('./src/config/db'),
  { createApp } = b('./src/app'),
  User = b('./src/models/user.model'),
  bcrypt = b('bcryptjs'),
  request = b('supertest');
let mongo, server, vite, browser;
const mails = [];
async function main() {
  mongo = await MongoMemoryServer.create({
    binary: {
      version: '8.0.12',
      downloadDir: path.resolve(__dirname, '../../Backend/.cache/mongodb'),
    },
  });
  await connectDB(mongo.getUri('security_web_isolated'));
  const app = createApp({
    jwtSecret: 'isolated-web-security-secret-longer-than-32-characters',
    corsOrigins: [],
    enableTestUi: false,
    mail: { key: 'test-only', from: 'test@example.test', appUrl: 'https://example.test' },
  });
  app.locals.mailFetch = async (url, o) => {
    mails.push(JSON.parse(o.body));
    return { ok: true };
  };
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const mailRoute = () =>
    mails
      .filter((m) => m.text.includes('?token='))
      .at(-1)
      .text.match(/#(\/[^\s]+)/)[1];
  await page.goto(url + '/#/registro');
  await page.getByLabel('Nombre de usuario', { exact: false }).fill('security_web');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('websecurity@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Web-pass-123');
  await page.getByRole('button', { name: 'Crear mi cuenta →', exact: true }).click();
  await page.getByText(/Revisa tu correo para activar tu cuenta/).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('koinonia-session')), null);
  const verification = mailRoute();
  await page.goto(url + '/#' + verification);
  await page.getByLabel('Contraseña de tu cuenta').fill('Web-pass-123');
  await page.getByRole('button', { name: 'Verificar correo', exact: true }).click();
  await page.getByText('Correo verificado. Ya puedes iniciar sesión.').waitFor();
  assert.ok(!page.url().includes('token='));
  await page.getByRole('link', { name: 'Iniciar sesión', exact: true }).last().click();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('websecurity@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Web-pass-123');
  await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
  await page.waitForURL('**/#/descubrir');
  await page.goto(url + '/#/recuperar');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('websecurity@example.test');
  await page.getByRole('button', { name: 'Enviar enlace de recuperación' }).click();
  await page.getByRole('status').filter({ hasText: 'Si existe una cuenta' }).waitFor();
  await page.goto(url + '/#' + mailRoute());
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('Changed-web-123');
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('Changed-web-123');
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
  await page.waitForURL('**/#/login');
  const admin = await User.create({
      email: 'adminweb@example.test',
      password: await bcrypt.hash('Admin-test-123', 12),
      role: 'admin',
      emailVerifiedAt: new Date(),
    }),
    adminToken = (
      await request(server)
        .post('/api/auth/login')
        .send({ email: admin.email, password: 'Admin-test-123' })
    ).body.token;
  await request(server)
    .post('/api/representatives')
    .set('Authorization', 'Bearer ' + adminToken)
    .send({ name: 'Rep invitado', email: 'repweb@example.test', position: 'Bienvenida' })
    .expect(201);
  await page.goto(url + '/#' + mailRoute());
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('Rep-test-123');
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill('Rep-test-123');
  await page.getByRole('button', { name: 'Aceptar invitación' }).click();
  await page
    .getByText('Invitación aceptada. Ya puedes iniciar sesión con tu contraseña.')
    .waitFor();
  const rep = await User.findOne({ email: 'repweb@example.test' });
  assert.ok(rep.emailVerifiedAt);
  assert.equal(rep.invitationPending, false);
  await page.goto(url + '/#/verificar-correo');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('missing@example.test');
  await page.getByRole('button', { name: 'Enviar enlace', exact: true }).click();
  await page.getByRole('button', { name: /Puedes reenviar en/ }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Puedes reenviar en/ }).isDisabled(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(
    'WEB seguridad OK: registro pendiente, verificación, recuperación, invitación, reenvío y móvil.',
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
