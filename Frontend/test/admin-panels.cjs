const assert = require('node:assert/strict'),
  path = require('node:path'),
  { createRequire } = require('node:module');
const { chromium } = createRequire(path.resolve(__dirname, '../../Backend/package.json'))(
  'playwright',
);
let vite, browser;
async function main() {
  const { createServer } = await import('vite');
  vite = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    envDir: false,
    server: { host: '127.0.0.1', port: 0 },
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let fail = false,
    populated = false,
    writes = 0;
  const long = 'Comunidad de encuentro y servicio con un nombre extenso '.repeat(3),
    now = new Date().toISOString();
  function rows(url) {
    if (!populated) return [];
    if (url.includes('users/manage'))
      return [
        {
          _id: 'u',
          name: long,
          email: 'persona@example.test',
          role: 'representative',
          active: true,
        },
      ];
    if (url.includes('experiences/manage'))
      return [
        {
          _id: 'x',
          title: long,
          body: long,
          displayName: long,
          createdAt: now,
          category: 'testimony',
          status: 'pending',
          church: { identification: { name: long } },
        },
      ];
    if (url.includes('churches/manage')) return [];
    if (url.includes('visits/manage'))
      return [
        {
          _id: 'v',
          churchName: long,
          visitorName: long,
          meeting: 'Encuentro',
          startsAt: now,
          status: 'sent',
          read: false,
        },
      ];
    if (url.includes('event-collaborations'))
      return [
        {
          eventId: 'e',
          churchId: 'c',
          churchName: long,
          status: 'pending',
          canAccept: true,
          history: [],
          event: { title: long, organizer: { name: long }, church: { name: long }, startsAt: now },
        },
      ];
    if (url.includes('security/mail'))
      return [
        {
          id: 'job',
          state: 'failed',
          source: 'simulated',
          transport: 'queue',
          attempts: 2,
          createdAt: now,
          failure: long,
          events: [],
          audit: [],
          canRetry: false,
        },
      ];
    return [];
  }
  await page.route('**/api/**', (r) => {
    if (r.request().method() !== 'GET') writes++;
    return r.fulfill({
      status: fail ? 503 : 200,
      json: fail
        ? { error: { message: 'Fallo simulado' } }
        : {
            data: rows(r.request().url()),
            hasMore: false,
            unread: 0,
            pagination: { total: 0, pages: 0 },
            total: 0,
            metrics: { volumes: [], eventVolumes: [], outboxPending: 0 },
            configuration: {},
            retentionDays: 30,
          },
    });
  });
  await page.route('**/admin-panels-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/admin-panels.jsx"></script></body></html>',
    }),
  );
  const base = 'http://127.0.0.1:' + vite.httpServer.address().port + '/admin-panels-test';
  for (const kind of ['users', 'experiences', 'visits', 'collaborations', 'security']) {
    await page.goto(base + '?kind=' + kind);
    await page.locator('.personal-empty h2').waitFor();
    assert.equal(await page.locator('.pagination').count(), 0);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    const summary = page.locator('main details summary').first();
    if (await summary.count()) {
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.ok(await summary.evaluate((e) => e.parentElement.open));
    }
    fail = true;
    await page.reload();
    await page.getByRole('alert').first().waitFor();
    assert.equal(await page.locator('.personal-empty').count(), 0);
    fail = false;
    populated = true;
    await page.reload();
    await page.locator('main article').first().waitFor();
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        kind + ' overflow ' + width,
      );
    }
    populated = false;
  }
  assert.equal(writes, 0);
  console.log(
    'ADMIN PANELS OK: five empty/error states, no empty pagination, keyboard details, 320/390/1440 widths, reduced motion, no writes.',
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
  });
