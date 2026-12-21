const path = require('path');
const net = require('net');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DEMO_DB_NAME = 'digital_menu_demo';
const uri = process.env.MONGODB_URI || '';

let demoUri;
if (!uri) {
  demoUri = `mongodb://127.0.0.1:27017/${DEMO_DB_NAME}`;
} else {
  const [base, qs = ''] = uri.split('?');
  demoUri = base.replace(/\/[^/]*$/, '') + '/' + DEMO_DB_NAME + (qs ? '?' + qs : '');
}

function portInUse(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(true));
    server.once('listening', () => server.close(() => resolve(false)));
    server.listen(port, '0.0.0.0');
  });
}

(async () => {
  const requestedPort = Number(process.env.PORT || 5001);
  const busy = await portInUse(requestedPort);
  const port = busy ? requestedPort + 1 : requestedPort;

  process.env.PORT = String(port);
  process.env.MONGODB_URI = demoUri;

  console.log('========================================================');
  console.log('[demo] backend -> SEPARATE demo database: digital_menu_demo');
  console.log('[demo] your real database is untouched.');
  if (busy) {
    console.log(`[demo] port ${requestedPort} is already in use by another server (likely your real backend).`);
    console.log(`[demo] demo backend will run on port ${port} instead.`);
  }
  console.log('========================================================');

  require('ts-node/register/transpile-only');
  require('../src/server.ts');
})();