const http = require('http');
const https = require('https');
const { logger } = require('../logger');
const fs = require('fs');
const path = require('path');
const { paths } = require('../constants');
const { session } = require('electron');
const tls = require('tls');
const { X509Certificate } = require('crypto');
const { Agent, request } = require('undici');

const stringifyJson = (e) =>
  JSON.stringify(e, Object.getOwnPropertyNames(e), 2);

const localCertificatePath = () =>
  path.join(paths.dotOperateDirectory, 'ssl', 'cert.pem');

const certificateFingerprint = (pem) => new X509Certificate(pem).fingerprint256;

// Chromium net error codes for setCertificateVerifyProc.
const CERT_VERIFIED = 0;
const CERT_REJECTED = -2;
const CERT_USE_CHROMIUM_RESULT = -3;

/** Pins localhost to `pinnedPem`, the cert.pem written at this launch. */
const createCertificateVerifyProc = (pinnedPem) => {
  const pinned = certificateFingerprint(pinnedPem);
  return ({ hostname, certificate }, callback) => {
    if (hostname !== 'localhost') {
      callback(CERT_USE_CHROMIUM_RESULT);
      return;
    }

    try {
      const presented = certificateFingerprint(certificate.data);
      if (presented !== pinned) {
        logger.electron(
          `Refusing localhost certificate ${presented}: expected ${pinned}`,
        );
        callback(CERT_REJECTED);
        return;
      }
      callback(CERT_VERIFIED);
    } catch (error) {
      logger.electron(
        `Refusing localhost certificate: ${stringifyJson(error)}`,
      );
      callback(CERT_REJECTED);
    }
  };
};

/**
 * Checks if a URL is reachable.
 */
const checkUrl = (url) => {
  return new Promise((resolve) => {
    logger.electron(`Checking URL in agent window: ${url}`);

    // Choose the correct module based on the protocol
    const client = url.startsWith('https') ? https : http;

    const request = client.request(url, { method: 'HEAD' }, (response) => {
      resolve(response.statusCode >= 200 && response.statusCode < 300);
    });

    request.on('error', () => resolve(false));
    request.end();
  });
};

/**
 * Configure session to handle self-signed certificates for localhost
 * This is the Electron equivalent of setting { ca: localCert } in Node.js HTTPS agent
 * @link docs: https://www.electronjs.org/docs/latest/api/session#sessetcertificateverifyprocproc
 */
const configureSessionCertificates = (pinnedPem) => {
  session.defaultSession.setCertificateVerifyProc(
    createCertificateVerifyProc(pinnedPem),
  );
};

const readLocalCertificate = () => {
  const certPath = localCertificatePath();
  if (!fs.existsSync(certPath)) {
    throw new Error('SSL certificate not found');
  }
  return fs.readFileSync(certPath, 'utf-8');
};

/**
 * An undici `connect` that accepts only a server presenting `pinnedPem`, by SHA-256
 * fingerprint: the rule the default session applies, with no chain building.
 * @param {string} pinnedPem
 * @returns {(options: { hostname: string, port: string, servername?: string }, callback: (error: Error | null, socket?: import('tls').TLSSocket) => void) => void}
 */
const createPinnedConnect = (pinnedPem) => {
  const pinned = certificateFingerprint(pinnedPem);
  return ({ hostname, port, servername }, callback) => {
    let settled = false;
    const settle = (error, socket) => {
      if (settled) return;
      settled = true;
      callback(error, socket);
    };
    const socket = tls.connect({
      host: hostname,
      port: Number(port),
      servername: servername || hostname,
      ALPNProtocols: ['http/1.1'],
      // Replaced by the fingerprint match below.
      rejectUnauthorized: false,
    });
    socket.once('secureConnect', () => {
      const presented = socket.getPeerX509Certificate()?.fingerprint256;
      if (presented !== pinned) {
        socket.destroy();
        settle(
          Object.assign(
            new Error(`Refusing certificate ${presented}: expected ${pinned}`),
            { code: 'ERR_CERT_NOT_PINNED' },
          ),
        );
        return;
      }
      settle(null, socket);
    });
    socket.once('error', (error) => settle(error));
  };
};

/**
 * @param {string} url
 * @param {{ pinnedPem?: string } & Record<string, any>} [options] the rest go to undici's `request`
 */
const secureRequest = async (url, { pinnedPem, ...options } = {}) =>
  request(url, {
    ...options,
    method: options.method || 'GET',
    dispatcher: new Agent({
      connect: createPinnedConnect(pinnedPem ?? readLocalCertificate()),
    }),
  });

/** The response body of `secureRequest`. */
const secureFetch = async (url, options) =>
  (await secureRequest(url, options)).body;

/** The status of `secureRequest`, with the body drained. */
const secureStatus = async (url, options) => {
  const { statusCode, body } = await secureRequest(url, options);
  await body.dump();
  return statusCode;
};

/** Until `pin`, `fetch` and `status` trust cert.pem on disk; after, they and the default session trust only the pin. */
const createCertificatePin = () => {
  let pinnedPem = null;
  return {
    /** @param {string} pem */
    pin: (pem) => {
      pinnedPem = pem;
      configureSessionCertificates(pem);
    },
    fetch: (url, options) =>
      secureFetch(url, { ...options, pinnedPem: pinnedPem ?? undefined }),
    status: (url, options) =>
      secureStatus(url, { ...options, pinnedPem: pinnedPem ?? undefined }),
  };
};

module.exports = {
  createCertificatePin,
  checkUrl,
  configureSessionCertificates,
  createCertificateVerifyProc,
  createPinnedConnect,
  stringifyJson,
  secureFetch,
  secureStatus,
};
