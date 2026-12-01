import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build, createServer, preview } from 'vite';
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const require = createRequire(new URL('../../Backend/package.json', import.meta.url));
const { chromium } = require('playwright'),
  supertest = require('supertest');
const { createApp } = require('./scripts/serve-search-lab-v2.cjs');
const { identity, churches: seed } = require('./test/semantic-v2-fixture.cjs');
const { prepareChurch } = require('./src/services/church-embedding-document.lab');
const { namespace } = require('./src/services/semantic/contracts');
const churches = structuredClone(seed),
  church = churches[0];
church.doctrine = { characteristics: ['Santa Trinidad'] };
church.community = { activities: ['Actividades deportivas', 'Voluntariado'] };
church.location.accessibilityDetails = { elevator: 'yes' };
const vector = Array.from({ length: 768 }, (_, i) => Number(i === 0));
const items = churches.flatMap(prepareChurch).map((d) => ({ ...d, embedding: vector }));
const search = require('./src/services/semantic/search').createSearch({
  config: { enabled: true, identity, concurrency: 2 },
  repository: { load: async () => ({ namespace: namespace(identity), items, churches }) },
  provider: { identity, embed: async () => ({ identity, vectors: [vector] }) },
});
const tmp = await mkdtemp(path.join(tmpdir(), 'koinonia-descripcion-'));
let browser,
  vite,
  prod,
  lab,
  app,
  delayNext,
  release,
  requestCount = 0;
async function startLab(port) {
  lab = http.createServer((req, res) => {
    requestCount++;
    app(req, res);
  });
  lab.listen(port, '127.0.0.1');
  await once(lab, 'listening');
  app = createApp({
    port: lab.address().port,
    search: async (...args) => {
      if (delayNext) {
        const started = delayNext;
        delayNext = null;
        await new Promise((resolve) => {
          release = resolve;
          started();
        });
      }
      return search(...args);
    },
  });
}
async function stopLab() {
  if (lab?.listening) {
    lab.closeAllConnections();
    await new Promise((resolve) => lab.close(resolve));
  }
}
try {
  const normal = require('./src/app').createApp({
    jwtSecret: 'local-test-only-secret-longer-than-32-characters',
    corsOrigins: [],
    enableTestUi: false,
  });
  for (const route of [
    '/api/discovery-description',
    '/discovery-description',
    '/local/discovery-description',
  ]) {
    const r = await supertest(normal).post(route).send({ query: 'Macul' }).expect(404);
    assert.match(r.text, /NOT_FOUND/);
  }
  await startLab(0);
  const port = lab.address().port;
  process.env.KOINONIA_LOCAL_LAB_PORT = String(port);
  process.env.KOINONIA_LOCAL_DESCRIPTION_SEARCH = 'true';
  vite = await createServer({ root, server: { host: '127.0.0.1', port: 0, hmr: false } });
  await vite.listen();
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  async function open(server, mobile = false) {
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10000);
    const labCalls = [],
      groups = [],
      diagnostics = [],
      errors = [],
      details = [];
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (
        u.pathname.includes('discovery-description') ||
        u.port === String(port) ||
        u.port === '4601' ||
        /^\/(?:status|interpret|review-rules|query)$/.test(u.pathname)
      )
        labCalls.push(req.url());
    });
    page.on('console', (m) => {
      if (m.type() === 'debug' && m.args()[0])
        diagnostics.push(
          m
            .args()[0]
            .jsonValue()
            .catch(() => null),
        );
      if (m.text().includes('Búsqueda descriptiva · consulta')) groups.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.startsWith('/api/')) {
        if (u.pathname === '/api/churches/' + church._id) {
          details.push(u.pathname);
          return route.fulfill({ json: { data: church } });
        }
        return route.fulfill({
          json: { data: [], pagination: { page: 1, total: 0, totalPages: 1 } },
        });
      }
      if (u.origin !== origin) return route.abort();
      return route.continue();
    });
    await page.goto(origin + '/#/descubrir');
    const panel = page.locator('.discovery-description-search'),
      summary = panel.locator('summary').first();
    await summary.focus();
    await page.keyboard.press('Enter');
    return { page, panel, groups, diagnostics, errors, details, labCalls };
  }
  for (const mobile of [false, true]) {
    const { page, panel, groups, diagnostics, errors, details } = await open(vite, mobile);
    const input = panel.getByRole('textbox'),
      status = panel.getByRole('status'),
      card = page.locator('.discovery-deck').getByRole('link', { name: /Ver perfil completo/ });
    await page.keyboard.press('Tab');
    assert.ok(await input.evaluate((el) => document.activeElement === el));
    async function submit(q) {
      await input.fill(q);
      await input.press('Enter');
    }
    for (const q of [
      'Busco iglesia en Ñuñoa',
      'Busco iglesia con Santa Trinidad',
      'Busco iglesia con ascensor',
      'Me interesa practicar deportes',
      'Me interesa practicar deportes y me gustaría participar en voluntariado',
    ]) {
      await submit(q);
      await card.waitFor();
      await page
        .locator('.discovery-deck')
        .getByRole('heading', { name: 'Por qué coincide con tu búsqueda' })
        .waitFor();
      assert.equal(await input.inputValue(), q);
    }
    await submit('Me interesa reparar telescopios');
    await status.filter({ hasText: 'información suficiente' }).waitFor();
    await submit('Necesito iglesia con piscina climatizada');
    await status.filter({ hasText: 'precisar' }).waitFor();
    const started = new Promise((resolve) => {
      delayNext = resolve;
    });
    await submit('Busco iglesia en Ñuñoa');
    await started;
    await status.filter({ hasText: 'Buscando' }).waitFor();
    await submit('Me interesa reparar telescopios');
    await status.filter({ hasText: 'información suficiente' }).waitFor();
    release();
    release = null;
    assert.equal(await card.count(), 0);
    assert.equal(await input.inputValue(), 'Me interesa reparar telescopios');
    await stopLab();
    await submit('Busco iglesia en Ñuñoa');
    await panel.getByRole('button', { name: 'Reintentar' }).waitFor();
    assert.equal(await input.inputValue(), 'Busco iglesia en Ñuñoa');
    await startLab(port);
    await panel.getByRole('button', { name: 'Reintentar' }).press('Enter');
    await card.waitFor();
    assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    assert.doesNotMatch(
      await panel.innerText(),
      /retrievalMs|criterios:|diagnóstico|interpretaciónMs|single_passage_support/i,
    );
    assert.ok(groups.length >= 8);
    const debug = (await Promise.all(diagnostics)).find((d) =>
      d?.consulta?.includes('practicar deportes y'),
    );
    assert.equal(debug.intereses.length, 2);
    assert.ok(debug.evidencia.length);
    assert.equal(typeof debug.retenidas, 'number');
    assert.equal(typeof debug.tiemposMs.total, 'number');
    await card.press('Enter');
    await page.waitForURL('**/#/iglesia/' + church._id + '?origen=descubrir');
    await page
      .getByRole('heading', { name: church.identification.name, exact: true })
      .first()
      .waitFor();
    assert.ok(details.length);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(mobile ? 'Móvil OK' : 'Escritorio OK');
  }
  await vite.close();
  vite = null;
  await build({ root, mode: 'production', build: { outDir: tmp }, logLevel: 'warn' });
  prod = await preview({ root, build: { outDir: tmp }, preview: { port: 0, host: '127.0.0.1' } });
  const before = requestCount,
    { page, panel, groups, diagnostics, labCalls } = await open(prod);
  await panel.getByText('Próximamente').waitFor();
  await panel.getByText('Ver preguntas de ejemplo').click();
  assert.equal(await panel.getByRole('textbox').count(), 0);
  assert.deepEqual(labCalls, []);
  assert.equal(requestCount, before);
  assert.deepEqual(groups, []);
  assert.ok(!(await Promise.all(diagnostics)).some((d) => d?.tiemposMs));
  await page.close();
  console.log(
    'Producción en localhost: Próximamente, cero solicitudes y cero grupos de diagnóstico. Backend normal: tres rutas 404.',
  );
} finally {
  release?.();
  await browser?.close();
  await vite?.close();
  if (prod) await new Promise((resolve) => prod.httpServer.close(resolve));
  await stopLab();
  await rm(tmp, { recursive: true, force: true });
}
