const dns = require('node:dns');
const { loadConfig } = require('../src/config/env');

const { mongoUri } = loadConfig();
if (
  process.env.NODE_ENV === 'production' ||
  new URL(mongoUri).pathname !== '/koinonia_synthetic_test_v2_local'
) {
  throw new Error(
    'Este arranque requiere la copia de desarrollo koinonia_synthetic_test_v2_local.',
  );
}

dns.setServers(['1.1.1.1', '8.8.8.8']);
require('../src/server');
