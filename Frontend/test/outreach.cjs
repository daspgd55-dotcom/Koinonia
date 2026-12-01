const assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs/promises'),
  { createRequire } = require('node:module');
const backend = createRequire(path.resolve(__dirname, '../../Backend/package.json')),
  f = backend('./test/helpers/outreach-fixture'),
  { chromium } = backend('playwright'),
  Access = backend('./src/models/church-outreach-access.model'),
  mail = backend('./src/services/church-outreach-mail.service');
let env, server, vite, browser, debugPage;
const out = path.resolve(__dirname, '../../outputs/invitaciones-verificacion'),
  errors = [],
  checks = [];
function done(s) {
  checks.push(s);
  console.log('PASS ' + s);
}
async function screenshot(page, name) {
  await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
}
async function screen(page) {
  for (const header of await page.locator('.outreach-header,.oa-page>header').all())
    assert.equal(
      await header.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgba(0, 0, 0, 0)',
    );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true,
    'horizontal overflow',
  );
}
async function main() {
  await fs.mkdir(out, { recursive: true });
  f.cfg.outreachMail.enabled = false;
  env = await f.start();
  await f.reset();
  const admin = await f.account(),
    desktop = await f.seed(admin, {
      name: 'QA Desktop · Iglesia ficticia',
      email: 'desktop@example.test',
    }),
    mobile = await f.seed(admin, {
      name: 'QA Mobile · Iglesia ficticia',
      email: 'mobile@example.test',
    }),
    pilot = await f.seed(admin, {
      name: 'QA Pilot · Vista previa ficticia',
      email: 'pilot@example.test',
    });
  const raw = await f.link(env.app, desktop.row, admin),
    mobileRaw = await f.link(env.app, mobile.row, admin);
  server = env.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': 'http://127.0.0.1:' + server.address().port },
    },
  });
  await vite.listen();
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  async function context(viewport, reducedMotion, user) {
    const ctx = await browser.newContext({ viewport, reducedMotion });
    await ctx.route('**/*', (route) => {
      const u = new URL(route.request().url());
      return ['127.0.0.1', 'localhost'].includes(u.hostname) ||
        ['data:', 'blob:'].includes(u.protocol)
        ? route.continue()
        : route.abort();
    });
    if (user)
      await ctx.addInitScript(
        ({ token }) => sessionStorage.setItem('koinonia-session', JSON.stringify(token)),
        { token: f.token(user) },
      );
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    debugPage = p;
    return { ctx, p };
  }
  const { ctx, p } = await context({ width: 1440, height: 1000 }, 'reduce');
  await p.goto(url + '/#/invitacion-iglesia?token=' + raw);
  await p.getByRole('button', { name: 'Comenzar', exact: true }).waitFor();
  assert.equal(
    (await Access.findOne({ invitation: desktop.row.id, purpose: 'institutional_link' }))
      .consumedAt,
    undefined,
  );
  await screenshot(p, 'desktop-inicio');
  await p.getByRole('button', { name: 'Comenzar', exact: true }).focus();
  await p.keyboard.press('Enter');
  await p.getByLabel('Tu nombre', { exact: true }).fill('Coordinación Desktop');
  await p.getByLabel('Tu vínculo con la iglesia').fill('Solo coordinación');
  await p.getByRole('button', { name: 'Continuar', exact: true }).click();
  assert.equal(
    await p.getByRole('checkbox', { name: 'También participaré como representante' }).isChecked(),
    false,
  );
  await p.getByRole('button', { name: 'Añadir representante', exact: true }).click();
  await p.getByLabel('Nombre', { exact: true }).fill('Persona Admin QA');
  await p.getByLabel('Correo', { exact: true }).fill('owner@example.test');
  await p.getByLabel('Función propuesta', { exact: true }).selectOption('administrator');
  await p.getByRole('button', { name: 'Añadir representante', exact: true }).click();
  await p.getByLabel('Nombre', { exact: true }).nth(1).fill('Persona Editora QA');
  await p.getByLabel('Correo', { exact: true }).nth(1).fill('owner@example.test');
  await p.getByRole('button', { name: 'Continuar', exact: true }).click();
  await p.getByRole('alert').filter({ hasText: 'Cada correo' }).waitFor();
  await p.getByLabel('Correo', { exact: true }).nth(1).fill('desktop@example.test');
  await p.getByRole('button', { name: 'Continuar', exact: true }).click();
  await p.getByRole('button', { name: 'Editar', exact: true }).first().click();
  assert.equal(
    await p.getByLabel('Tu nombre', { exact: true }).inputValue(),
    'Coordinación Desktop',
  );
  await p.getByRole('button', { name: 'Continuar', exact: true }).click();
  assert.equal(
    await p.getByLabel('Correo', { exact: true }).first().inputValue(),
    'owner@example.test',
  );
  await p.getByRole('button', { name: 'Continuar', exact: true }).click();
  for (const box of await p.getByRole('checkbox').all()) await box.check();
  await screen(p);
  await screenshot(p, 'desktop-revision');
  await p.route('**/api/church-outreach-access/response', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { message: 'Fallo simulado: reintenta sin perder respuestas' },
      }),
    }),
  );
  await p.getByRole('button', { name: 'Enviar propuesta a revisión' }).click();
  await p.getByRole('alert').filter({ hasText: 'Fallo simulado' }).waitFor();
  assert.ok(await p.getByText('owner@example.test', { exact: true }).count());
  await p.unroute('**/api/church-outreach-access/response');
  await p.getByRole('button', { name: 'Enviar propuesta a revisión' }).click();
  await p.getByRole('heading', { name: 'Recibimos tu propuesta' }).waitFor();
  const saved = await f.Invitation.findById(desktop.row.id);
  assert.equal(saved.respondentParticipates, false);
  assert.equal(saved.proposedRepresentatives.length, 2);
  await screenshot(p, 'desktop-recibida');
  done(
    'Desktop: teclado, coordinador externo, correo compartido, duplicados, retroceso, error recuperable y recepción',
  );
  await ctx.close();
  const mob = await context({ width: 390, height: 844 }, 'reduce');
  await mob.p.goto(url + '/#/invitacion-iglesia?token=' + mobileRaw);
  await mob.p.getByRole('button', { name: 'Comenzar', exact: true }).click();
  await mob.p.getByLabel('Tu nombre', { exact: true }).fill('Coordinación Mobile');
  await mob.p.getByLabel('Tu vínculo con la iglesia').fill('Miembro');
  await mob.p.getByRole('button', { name: 'Continuar', exact: true }).click();
  const participate = mob.p.getByRole('checkbox', {
    name: 'También participaré como representante',
  });
  await participate.focus();
  await mob.p.keyboard.press('Space');
  await mob.p.getByLabel('Tu correo como representante').fill('mobile@example.test');
  await mob.p.getByLabel('Función propuesta', { exact: true }).selectOption('administrator');
  await mob.p.getByRole('button', { name: 'Continuar', exact: true }).click();
  for (const box of await mob.p.getByRole('checkbox').all()) {
    await box.focus();
    await mob.p.keyboard.press('Space');
  }
  assert.equal(
    await mob.p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
    true,
  );
  const widths = await mob.p
    .locator('.outreach-check')
    .first()
    .evaluate((el) => ({
      box: el.querySelector('input').getBoundingClientRect().width,
      text: el.querySelector('span').getBoundingClientRect().width,
    }));
  assert.equal(widths.box, 20);
  assert.ok(widths.text > 180);
  await screen(mob.p);
  await screenshot(mob.p, 'mobile-revision');
  await mob.p.getByRole('button', { name: 'Enviar propuesta a revisión' }).click();
  await mob.p.getByRole('heading', { name: 'Recibimos tu propuesta' }).waitFor();
  assert.equal((await f.Invitation.findById(mobile.row.id)).respondentParticipates, true);
  done(
    'Mobile 390px: participación propia, correo destinatario, casillas legibles, teclado y reduced-motion',
  );
  await mob.ctx.close();
  const a = await context({ width: 1440, height: 1000 }, 'no-preference', admin);
  await a.p.goto(url + '/#/administracion/invitaciones');
  await a.p
    .getByRole('heading', { name: desktop.church.identification.name, exact: true })
    .waitFor();
  await screen(a.p);
  await screenshot(a.p, 'admin-desktop-bandeja');
  await a.p
    .locator('.oa-card')
    .filter({
      has: a.p.getByRole('heading', { name: desktop.church.identification.name, exact: true }),
    })
    .getByRole('button', { name: 'Abrir ciclo' })
    .click();
  await a.p
    .getByLabel('Motivo de la revisión o acción')
    .fill('Revisión aislada con borrador conservado');
  await a.p.getByLabel('Decisión para Persona Admin QA').selectOption('approved');
  await a.p.getByLabel('Decisión para Persona Editora QA').selectOption('approved');
  let current = await f.Invitation.findById(desktop.row.id);
  await f.base.act(
    current.id,
    current.version,
    {
      action: 'review_target',
      reason: 'Cambio concurrente simulado',
      acknowledgeInactive: true,
      acknowledgeExistingTeam: true,
    },
    admin,
  );
  await a.p.getByRole('button', { name: 'Guardar decisiones seleccionadas' }).click();
  await a.p.getByRole('alert').waitFor();
  assert.equal(
    await a.p.getByLabel('Motivo de la revisión o acción').inputValue(),
    'Revisión aislada con borrador conservado',
  );
  await a.p.getByRole('button', { name: 'Actualizar contexto', exact: true }).click();
  await a.p.getByRole('button', { name: 'Revisé los cambios; usar esta versión' }).click();
  await a.p.getByRole('button', { name: 'Guardar decisiones seleccionadas' }).click();
  await a.p.getByRole('status').filter({ hasText: 'Cambio guardado' }).waitFor();
  await a.p.getByRole('heading', { name: 'Invitaciones individuales' }).waitFor();
  await screenshot(a.p, 'admin-desktop-detalle');
  assert.equal((await f.Church.findById(desktop.church.id)).representatives.length, 0);
  await a.p.getByRole('button', { name: 'Añadir representante al lote de correo' }).first().click();
  await a.p.getByRole('button', { name: /Correos y lotes/ }).click();
  await a.p.getByRole('button', { name: 'Ver correos y exclusiones' }).click();
  await a.p.getByText('Sin exclusiones detectadas').waitFor();
  await a.p.getByRole('button', { name: 'Guardar lote preparado' }).click();
  await a.p.getByRole('button', { name: 'Simular con el estado actual' }).click();
  await a.p.getByRole('heading', { name: 'Resultado de simulación' }).waitFor();
  assert.equal(
    await a.p.getByRole('button', { name: 'Confirmar envío de este lote' }).isDisabled(),
    true,
  );
  await screen(a.p);
  await screenshot(a.p, 'admin-lote-simulado');
  done(
    'Admin desktop: revisión concurrente, borrador conservado, aprobación sin acceso, selección y simulación sin envío',
  );
  await a.ctx.close();
  const am = await context({ width: 390, height: 844 }, 'reduce', admin);
  await am.p.goto(url + '/#/administracion/invitaciones');
  await am.p
    .getByRole('heading', { name: desktop.church.identification.name, exact: true })
    .waitFor();
  await screen(am.p);
  await screenshot(am.p, 'admin-mobile-bandeja');
  await am.p.getByRole('button', { name: /Correos y lotes/ }).click();
  await am.p.getByRole('heading', { name: 'Preparación de correos' }).waitFor();
  await screen(am.p);
  done('Admin móvil: bandeja, contadores y correos sin desbordamiento');
  await am.ctx.close();
  const memberSvc = backend('./src/services/church-outreach-member.service');
  current = await f.Invitation.findById(desktop.row.id);
  const memberLink = await memberSvc.issue(
      current.id,
      'owner@example.test',
      current.version,
      admin,
    ),
    person = await context({ width: 1280, height: 900 }, 'reduce');
  await person.p.goto(url + memberLink.path);
  await person.p.getByRole('main').getByRole('link', { name: 'Crear cuenta', exact: true }).click();
  await person.p.getByLabel('Nombre', { exact: false }).first().fill('Persona Admin QA');
  await person.p.locator('input[name=username]').fill('qaowner');
  await person.p.getByLabel('Correo electrónico', { exact: true }).fill('owner@example.test');
  await person.p.getByLabel('Contraseña', { exact: true }).fill(f.password);
  await person.p.locator('form button.primary').click();
  await person.p.getByRole('button', { name: 'Consultar mi invitación' }).waitFor();
  await person.p.getByRole('button', { name: 'Consultar mi invitación' }).click();
  await person.p.getByRole('button', { name: 'Aceptar participación' }).click();
  await person.p.getByRole('heading', { name: 'Participación aceptada' }).waitFor();
  await screenshot(person.p, 'representante-aceptacion');
  await person.p.getByRole('button', { name: 'Iniciar sesión y abrir esta iglesia' }).click();
  await person.p.getByLabel('Correo electrónico', { exact: true }).fill('owner@example.test');
  await person.p.getByLabel('Contraseña', { exact: true }).fill(f.password);
  await person.p.locator('form button.primary').click();
  await person.p.waitForURL('**/#/administracion?iglesia=' + desktop.church.id);
  await person.p
    .getByRole('heading', { name: desktop.church.identification.name, exact: true })
    .waitFor();
  done(
    'Representante: registro habitual, aceptación con cuenta, relogin y administración dirigida',
  );
  await person.ctx.close();
  f.legal.current = () => ({ enabled: false });
  const pending = await f.seed(admin, {
      name: 'QA textos pendientes',
      email: 'pending@example.test',
    }),
    pendingRaw = await f.link(env.app, pending.row, admin),
    blocked = await context({ width: 390, height: 844 }, 'reduce');
  await blocked.p.goto(url + '/#/invitacion-iglesia?token=' + pendingRaw);
  await blocked.p.getByRole('button', { name: 'Comenzar', exact: true }).click();
  await blocked.p.getByLabel('Tu nombre', { exact: true }).fill('QA pendiente');
  await blocked.p.getByLabel('Tu vínculo con la iglesia').fill('Contacto');
  await blocked.p.getByRole('button', { name: 'Continuar', exact: true }).click();
  await blocked.p.getByRole('checkbox', { name: 'También participaré como representante' }).check();
  await blocked.p.getByLabel('Tu correo como representante').fill('pending@example.test');
  await blocked.p.getByRole('button', { name: 'Continuar', exact: true }).click();
  assert.equal(
    await blocked.p.getByRole('button', { name: 'Enviar propuesta a revisión' }).isDisabled(),
    true,
  );
  await screenshot(blocked.p, 'mobile-legales-pendientes');
  await blocked.p.goto(url + '/#/');
  assert.equal(
    await blocked.p.getByRole('link', { name: 'Iniciar inscripción', exact: true }).count(),
    1,
  );
  await blocked.p.goto(url + '/#/inscribe-tu-iglesia');
  await blocked.p.getByRole('heading', { name: 'Inscribe tu iglesia', exact: true }).waitFor();
  done(
    'Inscripción pública en inicio; invitaciones dirigidas por enlace privado; legales pendientes bloquean envío',
  );
  await blocked.ctx.close();
  f.legal.current = () => structuredClone(f.legalFixture);
  const preview = await mail.plans(
    [{ invitation: pilot.row.id, kind: 'institutional', reminder: false }],
    f.cfg,
  );
  await fs.writeFile(
    path.join(out, 'vista-previa-sintetica.json'),
    JSON.stringify(
      { notice: 'EJEMPLO AISLADO: iglesia y correo ficticios; sin token y sin envío', ...preview },
      null,
      2,
    ),
  );
  assert.equal(await backend('./src/models/mail-job.model').countDocuments(), 0);
  assert.deepEqual(errors, []);
  await fs.writeFile(
    path.join(out, 'ui-results.json'),
    JSON.stringify(
      {
        checks,
        errors,
        viewports: ['1440x1000', '390x844', '1280x900'],
        mailJobs: 0,
        externalNetwork: 'blocked',
      },
      null,
      2,
    ),
  );
  console.log('UI_OK ' + checks.length);
}
main()
  .catch(async (e) => {
    console.error(e);
    if (debugPage && !debugPage.isClosed())
      await screenshot(debugPage, 'ui-failure').catch(() => {});
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    await vite?.close();
    await new Promise((r) => (server ? server.close(r) : r()));
    await env?.stop();
  });
