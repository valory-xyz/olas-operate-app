/** Electron entry for certificatePin.e2e.test.ts. */
const https = require('https');
const net = require('net');
const os = require('os');
const path = require('path');
const { app } = require('electron');

const ELECTRON = path.resolve(__dirname, '../../../../electron');
const { createCertificatePin, secureFetch } = require(
  `${ELECTRON}/utils/certificate`,
);
const { checkTokenRequired } = require(`${ELECTRON}/utils/launchConfig`);
const { createLocalCertificate } = require(
  `${ELECTRON}/utils/localCertificate`,
);

app.setPath('userData', path.join(process.cwd(), 'user-data'));

/** A middleware stand-in: `/api` answers `apiStatus`, `/shutdown` answers JSON. */
const serve = ({ keyPem, certPem }, apiStatus) =>
  new Promise((resolve) => {
    const server = https.createServer(
      { key: keyPem, cert: certPem },
      (request, response) => {
        const status = request.url === '/api' ? apiStatus : 200;
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end('{"stopped":true}');
      },
    );
    server.listen(0, 'localhost', () =>
      resolve(`https://localhost:${server.address().port}`),
    );
  });

/** Accepts connections and never answers the TLS handshake. */
const silent = () =>
  new Promise((resolve) => {
    const server = net.createServer(() => {});
    server.listen(0, 'localhost', () =>
      resolve(`https://localhost:${server.address().port}`),
    );
  });

const outcome = async (run) => {
  try {
    return { ok: await run() };
  } catch (error) {
    return { error: error.code ?? error.message };
  }
};

app
  .whenReady()
  .then(async () => {
    const pearl = createLocalCertificate();
    const other = createLocalCertificate();
    const enforcing = await serve(pearl, 401);
    const open = await serve(pearl, 200);
    const stuck = await silent();

    const pin = createCertificatePin();
    pin.pin(pearl.certPem);
    const quiet = { electron: () => {} };

    const result = {
      shutdown: await outcome(async () =>
        (await pin.fetch(`${enforcing}/shutdown`)).json(),
      ),
      status: await outcome(() => pin.status(`${enforcing}/api`)),
      otherPin: await outcome(() =>
        secureFetch(`${enforcing}/shutdown`, { pinnedPem: other.certPem }),
      ),
      tokenRequired: await checkTokenRequired({
        backendUrl: enforcing,
        requestStatus: pin.status,
        logger: quiet,
      }),
      stuck: await (async () => {
        const started = Date.now();
        const result = await outcome(() => pin.fetch(`${stuck}/shutdown`));
        return { ...result, seconds: Math.round((Date.now() - started) / 1000) };
      })(),
      tokenNotRequired: await checkTokenRequired({
        backendUrl: open,
        requestStatus: pin.status,
        logger: quiet,
      }),
    };
    process.stdout.write(`E2E_RESULT ${JSON.stringify(result)}${os.EOL}`);
    app.exit(0);
  })
  .catch((error) => {
    process.stderr.write(`E2E setup failed: ${error}${os.EOL}`);
    app.exit(1);
  });
