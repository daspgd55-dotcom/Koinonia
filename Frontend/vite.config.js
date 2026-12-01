import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ command, mode }) => {
  const localEnv = loadEnv(mode, process.cwd(), 'KOINONIA_');
  const localDescription =
    command === 'serve' &&
    mode === 'development' &&
    (process.env.KOINONIA_LOCAL_DESCRIPTION_SEARCH ??
      localEnv.KOINONIA_LOCAL_DESCRIPTION_SEARCH) === 'true';
  const apiProxy = {
    '/api': { target: process.env.API_TARGET || 'http://127.0.0.1:3000', changeOrigin: true },
  };
  const labPort = localDescription ? Number(process.env.KOINONIA_LOCAL_LAB_PORT || 4601) : 4601;
  if (!Number.isInteger(labPort) || labPort < 1 || labPort > 65535)
    throw Error('Puerto local del laboratorio inválido');
  const labOrigin = 'http://127.0.0.1:' + labPort;
  const labProxy = {
    '^/local/discovery-description$': {
      target: labOrigin,
      changeOrigin: true,
      rewrite: () => '/discovery-description',
      bypass(req) {
        if (req.method !== 'POST' || !req.headers.origin) return false;
        try {
          const origin = new URL(req.headers.origin);
          if (
            !['http:', 'https:'].includes(origin.protocol) ||
            origin.host !== req.headers.host ||
            !/^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(origin.hostname)
          )
            return false;
        } catch {
          return false;
        }
      },
      configure(proxy) {
        proxy.on('proxyReq', (out) => {
          out.setHeader('Origin', labOrigin);
          out.removeHeader('Authorization');
          out.removeHeader('Cookie');
        });
      },
    },
  };
  const buildId = new Date().toISOString();
  const env = loadEnv(mode, process.cwd(), 'VITE_'),
    api = (process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL || '').trim();
  // cPanel serves static files only; production must call the Render API.
  return {
    plugins: [
      {
        name: 'build-version',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ buildId }),
          });
        },
      },
    ],
    define: {
      __LOCAL_DESCRIPTION_SEARCH__: JSON.stringify(localDescription),
      ...(command === 'build'
        ? {
            __APP_BUILD__: JSON.stringify(buildId),
            'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
              api || 'https://david-07tv.onrender.com/api',
            ),
          }
        : {}),
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { ...apiProxy, ...(localDescription ? labProxy : {}) },
    },
    preview: { proxy: apiProxy },
  };
});
