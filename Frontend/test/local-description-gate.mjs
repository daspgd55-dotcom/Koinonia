import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build, createServer, preview } from 'vite';
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const { chromium } = createRequire(new URL('../../Backend/package.json', import.meta.url))(
  'playwright',
);
const output = await mkdtemp(path.join(tmpdir(), 'koinonia-gate-'));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  });
  async function check(server, expected, remote = false) {
    const port = server.httpServer.address().port,
      base = 'http://127.0.0.1:' + port;
    const origin = remote ? 'http://koinonia.test:' + port : base;
    const page = await browser.newPage(),
      unexpected = [];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { data: [] } });
      if (
        ![origin, base].includes(url.origin) ||
        /^\/(?:status|interpret|query|review-rules)$/.test(url.pathname)
      ) {
        unexpected.push(url.pathname);
        return route.abort();
      }
      if (remote)
        return route.fulfill({
          response: await route.fetch({ url: base + url.pathname + url.search }),
        });
      return route.continue();
    });
    try {
      await page.goto(origin + '/#/descubrir');
      const badge = page.locator(
        '.discovery-description-search summary > .description-coming-badge',
      );
      await badge.waitFor();
      assert.equal(await badge.textContent(), expected);
      await badge.click();
      assert.deepEqual(unexpected, []);
      console.log(origin, expected);
    } finally {
      await page.close();
    }
  }
  for (const value of ['false', 'true']) {
    process.env.KOINONIA_LOCAL_DESCRIPTION_SEARCH = value;
    const server = await createServer({ root, server: { host: '127.0.0.1', port: 0, hmr: false } });
    try {
      await server.listen();
      await check(server, value === 'true' ? 'Desarrollo local' : 'Próximamente');
      if (value === 'true') await check(server, 'Próximamente', true);
    } finally {
      await server.close();
    }
  }
  await build({ root, mode: 'production', build: { outDir: output }, logLevel: 'warn' });
  const server = await preview({
    root,
    build: { outDir: output },
    preview: { host: '127.0.0.1', port: 0 },
  });
  try {
    await check(server, 'Próximamente');
  } finally {
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
} finally {
  await browser?.close();
  await rm(output, { recursive: true, force: true });
}
