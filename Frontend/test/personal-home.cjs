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
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0 },
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let mode = 'data';
  await page.route('**/api/**', (r) =>
    r.fulfill({
      status: mode === 'error' ? 503 : 200,
      json:
        mode === 'error'
          ? { error: { message: 'Prueba' } }
          : {
              data:
                mode === 'empty'
                  ? []
                  : r.request().url().includes('/events')
                    ? [
                        {
                          _id: 'event1',
                          title: 'Encuentro publicado de prueba',
                          startsAt: '2026-11-20T13:00:00Z',
                          organizer: { name: 'Iglesia de prueba' },
                          location: { commune: 'Santiago' },
                        },
                      ]
                    : [
                        {
                          _id: 'church1',
                          identification: {
                            name: 'Una iglesia con un nombre muy largo para comprobar el ajuste de texto en pantallas pequeñas',
                          },
                          location: { commune: 'Santiago' },
                        },
                      ],
            },
    }),
  );
  await page.route('**/home-layout-test*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/test/fixtures/home-layout.jsx"></script></body></html>',
    }),
  );
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/home-layout-test?personal';
  await page.route('https://image.test/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#061A34"/><text x="80" y="170" fill="white" font-size="48">Comunidad de prueba</text></svg>',
    }),
  );
  let variant = 'empty';
  const church = {
    _id: 'c1',
    identification: { name: 'Mi comunidad con un nombre muy largo '.repeat(3) },
    location: { commune: 'Comuna' },
    media: [{ type: 'image', category: 'banner', url: 'https://image.test/banner.svg' }],
  };
  await page.route('**/api/users/me/home*', (r) =>
    r.fulfill({
      status: variant === 'error' ? 503 : 200,
      json:
        variant === 'error'
          ? { error: { message: 'Fallo simulado' } }
          : {
              data: {
                personalized: variant !== 'empty',
                hasSaved: variant === 'saved',
                hasMembership: ['member', 'both'].includes(variant),
                membership: ['member', 'both'].includes(variant) ? church : null,
                followingCount: ['follow', 'both'].includes(variant) ? 1 : 0,
                following: ['follow', 'both'].includes(variant) ? [church] : [],
                followingPagination: {
                  page: 1,
                  limit: 12,
                  total: ['follow', 'both'].includes(variant) ? 1 : 0,
                },
                events: ['follow', 'both'].includes(variant)
                  ? [
                      {
                        _id: 'e1',
                        title: 'Novedad de mi comunidad',
                        startsAt: '2099-01-01T12:00:00Z',
                        organizer: { name: church.identification.name },
                        eventStatus: 'scheduled',
                      },
                    ]
                  : [],
              },
            },
    }),
  );
  for (variant of ['empty', 'saved', 'member', 'follow', 'both', 'error']) {
    await page.goto(url);
    if (variant === 'error') {
      await page.getByRole('alert').waitFor();
      assert.equal(await page.locator('.landing-hero').count(), 0);
      continue;
    }
    if (variant === 'empty') {
      await page.locator('.landing-hero').waitFor();
      continue;
    }
    await page.locator('.personal-home').waitFor();
    assert.equal(await page.locator('.home-personal-heading a').count(), 0);
    assert.equal(await page.locator('.landing-hero').count(), 0);
    assert.equal(
      await page.getByRole('heading', { name: 'Iglesias para conocer', exact: true }).count(),
      0,
    );
    if (['member', 'both'].includes(variant))
      await page.getByRole('region', { name: 'Mi iglesia', exact: true }).waitFor();
    if (['follow', 'both'].includes(variant)) {
      await page.getByRole('heading', { name: 'Novedad de mi comunidad', exact: true }).waitFor();
      await page.locator('.home-following summary').focus();
      await page.keyboard.press('Enter');
      assert.ok(await page.locator('.home-following').evaluate((e) => e.open));
    }
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.equal(
        await page
          .locator('.home-personal-heading')
          .evaluate((e) => getComputedStyle(e).backgroundColor),
        'rgba(0, 0, 0, 0)',
      );
      if (variant === 'both')
        await page.screenshot({
          path: path.resolve(__dirname, '../.cache/journey/personal-home-' + width + '.png'),
          fullPage: true,
        });
    }
  }
  console.log(
    'PERSONAL HOME OK: no relations, saved only, membership, follows, errors, keyboard and mobile/desktop.',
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
