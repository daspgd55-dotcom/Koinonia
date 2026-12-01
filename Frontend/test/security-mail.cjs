const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module'),
  backend = createRequire(path.resolve(__dirname, '../../Backend/package.json'));
const { chromium } = backend('playwright'),
  { MongoMemoryServer } = backend('mongodb-memory-server'),
  { connectDB, disconnectDB } = backend('./src/config/db'),
  { createApp } = backend('./src/app'),
  User = backend('./src/models/user.model'),
  Job = backend('./src/models/mail-job.model'),
  queue = backend('./src/services/mail-queue.service'),
  bcrypt = backend('bcryptjs');
let mongo, server, vite, browser;
async function main() {
  mongo = await MongoMemoryServer.create({
    binary: {
      version: '8.0.12',
      downloadDir: path.resolve(__dirname, '../../Backend/.cache/mongodb'),
    },
  });
  await connectDB(mongo.getUri('mail_panel_isolated'));
  const password = 'Test-browser-123',
    cfg = {
      verificationPaused: true,
      jwtSecret: 'isolated-mail-panel-secret-more-than-32-characters',
      corsOrigins: [],
      enableTestUi: false,
      securityPolicy: { mailQueueEnabled: true },
      mail: { key: 'fake', from: 'test@example.test', appUrl: 'https://example.test' },
      mailQueue: { activeKeyId: 'test', keys: { test: Buffer.alloc(32, 9).toString('base64') } },
    };
  for (const role of ['admin', 'representative'])
    await User.create({
      email: role + '@example.test',
      password: await bcrypt.hash(password, 4),
      role,
      onboarding: { status: 'completed' },
    });
  const item = queue.notice(cfg, 'private@example.test');
  await Job.create({
    _id: item.id,
    payload: item.payload,
    expiresAt: item.expiresAt,
    state: 'retry',
    source: 'simulated',
    attempts: 1,
    nextAttemptAt: new Date(0),
    failure: 'network_or_timeout',
  });
  server = createApp(cfg).listen(0, '127.0.0.1');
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
  for (const role of ['admin', 'representative']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(15000);
    await page.goto(url + '/#/login');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(role + '@example.test');
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión →', exact: true }).click();
    await page.waitForURL('**/#/descubrir');
    await page.goto(url + '/#/administracion/seguridad');
    if (role === 'admin') {
      await page.getByRole('heading', { name: 'Seguridad y correo', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Reintentar este trabajo' }).waitFor();
      assert.ok(!(await page.locator('body').innerText()).includes('private@example.test'));
      page.on('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'Reintentar este trabajo' }).click();
      await page
        .getByText(
          'Reintento en cola. El worker comprobará nuevamente la vigencia antes de enviarlo.',
        )
        .waitFor();
      assert.equal((await Job.findById(item.id)).manualRetries, 1);
      await page.getByLabel('Estado del trabajo').selectOption('failed');
      await page.getByText('No hay trabajos con este filtro.').waitFor();
      await page.getByText('Simular limpieza', { exact: true }).click();
      await page.getByRole('button', { name: 'Simular sin limpiar' }).click();
      await page.getByText(/Cuentas protegidas: 2/).waitFor();
      await page.getByText('Revisar invitaciones', { exact: true }).click();
      await page.getByRole('button', { name: 'Consultar invitaciones' }).click();
      await page.getByText('No hay invitaciones pendientes de activación.').waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    } else {
      await page.getByRole('heading', { name: 'Acceso restringido' }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Seguridad y correo' }).count(), 0);
    }
    await page.close();
  }
  console.log(
    'MAIL PANEL WEB OK: admin, representante denegado, reintento, privacidad, filtro vacío y móvil.',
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
