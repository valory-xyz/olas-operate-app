/** Electron entry for tokenHeader.e2e.test.ts; never prints a header value. */
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, session } = require('electron');
const { pki } = require('node-forge');

const ELECTRON = path.resolve(__dirname, '../../../../electron');
const { configureSessionCertificates } = require(
  `${ELECTRON}/utils/certificate`,
);
const { secureMainWindow } = require(`${ELECTRON}/windows/mainWindow`);
const { createAgentUiController } = require(`${ELECTRON}/windows/agentUi`);
const { registerOnRampIpc } = require(`${ELECTRON}/windows/onRamp`);
const {
  AGENT_UI_PARTITION,
  POPUP_PARTITIONS,
} = require(`${ELECTRON}/constants`);

const TOKEN = process.env.E2E_LAUNCH_TOKEN;
const CALLERS = ['main', 'subframe', 'agent-ui', 'popup'];
/** Callers in their own sessions, which (as in Pearl) do not trust the middleware's certificate. */
const ISOLATED_CALLERS = {
  'agent-ui': AGENT_UI_PARTITION,
  popup: POPUP_PARTITIONS.ONRAMP,
};
const TIMEOUT_MS = 30000;

app.setPath('userData', path.join(process.cwd(), 'user-data'));

/** A self-signed localhost certificate, as Pearl writes to .operate/ssl at launch. */
const createCertificate = () => {
  const keys = pki.rsa.generateKeyPair(2048);
  const cert = pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const attrs = [{ name: 'commonName', value: 'localhost' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey);
  return {
    key: pki.privateKeyToPem(keys.privateKey),
    cert: pki.certificateToPem(cert),
  };
};

const listen = (server, host) =>
  new Promise((resolve) => {
    server.listen(0, host, () => resolve(server.address().port));
  });

/** One page per path; each calls the middleware once, as `caller`. */
const pageServer = (pages) =>
  http.createServer((request, response) => {
    const body = pages[new URL(request.url, 'http://page').pathname];
    response.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html' });
    response.end(body ?? '');
  });

const callMiddleware = (middlewareOrigin, caller) =>
  `<script>fetch('${middlewareOrigin}/api?caller=${caller}', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => {});</script>`;

/** The result line is printed only when every caller was heard; a failed run prints none. */
const finish = (received, exitCode) => {
  const line = `${JSON.stringify(received)}${os.EOL}`;
  if (exitCode === 0) process.stdout.write(`E2E_RESULT ${line}`);
  else process.stderr.write(`E2E incomplete: ${line}`);
  app.exit(exitCode);
};

app.whenReady().then(async () => {
  const received = {};
  const { key, cert } = createCertificate();

  const middleware = https.createServer({ key, cert }, (request, response) => {
    const cors = {
      'Access-Control-Allow-Origin': request.headers.origin ?? '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST',
    };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, cors);
      response.end();
      return;
    }
    const caller = new URL(request.url, 'https://localhost').searchParams.get(
      'caller',
    );
    const { authorization } = request.headers;
    let carried = 'other';
    if (authorization === undefined) carried = 'none';
    else if (authorization === `Bearer ${TOKEN}`) carried = 'launch-token';
    received[caller] = {
      authorization: carried,
      origin: request.headers.origin ?? null,
    };
    response.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
    response.end('{}');
    if (CALLERS.every((name) => received[name])) finish(received, 0);
  });
  const middlewareOrigin = `https://localhost:${await listen(middleware, 'localhost')}`;

  const agentUi = pageServer({
    '/': callMiddleware(middlewareOrigin, 'agent-ui'),
    '/frame': callMiddleware(middlewareOrigin, 'subframe'),
  });
  const agentUiUrl = `http://127.0.0.1:${await listen(agentUi, '127.0.0.1')}`;

  const pearl = pageServer({
    '/': `${callMiddleware(middlewareOrigin, 'main')}<iframe src="${agentUiUrl}/frame"></iframe>`,
    '/onramp': callMiddleware(middlewareOrigin, 'popup'),
  });
  const pearlOrigin = `http://localhost:${await listen(pearl, 'localhost')}`;

  // As in Pearl: only the default session pins the middleware's certificate.
  configureSessionCertificates(cert);
  // Observe-only: a request the stand-in never receives is recorded with its error.
  Object.entries(ISOLATED_CALLERS).forEach(([caller, partition]) =>
    session
      .fromPartition(partition)
      .webRequest.onErrorOccurred(
        { urls: [`${middlewareOrigin}/*`] },
        ({ error }) => {
          if (received[caller]) return;
          received[caller] = { authorization: 'not-delivered', error };
          if (CALLERS.every((name) => received[name])) finish(received, 0);
        },
      ),
  );

  const mainWindow = new BrowserWindow({
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  secureMainWindow(mainWindow, { pearlOrigin, middlewareOrigin, token: TOKEN });
  await mainWindow.loadURL(pearlOrigin);

  createAgentUiController(mainWindow, { url: agentUiUrl }).setBounds({
    x: 0,
    y: 0,
    width: 400,
    height: 300,
  });

  const onRampHandlers = {};
  registerOnRampIpc(
    {
      handle: (channel, handler) => {
        onRampHandlers[channel] = handler;
      },
    },
    { getBaseUrl: () => pearlOrigin, getSize: () => ({ width: 400, height: 300 }) },
  );
  await onRampHandlers['onramp-window-show']({}, 1, 'Gnosis', 'XDAI', '');

  setTimeout(() => finish(received, 1), TIMEOUT_MS);
}).catch((error) => {
  process.stderr.write(`E2E setup failed: ${error}${os.EOL}`);
  finish({}, 1);
});
