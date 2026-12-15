const http = require('http');
const https = require('https');
const { logger } = require('../logger');
const fs = require('fs');
const path = require('path');
const { paths } = require('../constants');
const { session } = require('electron');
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
 * @param {string} url
 * @param {{ ca?: string } & Record<string, any>} [options] the rest go to undici's `request`
 */
const secureFetch = async (url, { ca, ...options } = {}) => {
  const agent = new Agent({
    connect: {
      ca: ca ?? readLocalCertificate(),
      rejectUnauthorized: true,
    },
  });

  const { body } = await request(url, {
    ...options,
    method: options.method || 'GET',
    dispatcher: agent,
  });

  return body;
};

/**
 * The cert.pem this launch wrote. Once pinned, the default session and `fetch` trust only it;
 * before that, `fetch` trusts cert.pem on disk.
 */
const createCertificatePin = () => {
  let pinnedPem = null;
  return {
    /** @param {string} pem */
    pin: (pem) => {
      pinnedPem = pem;
      configureSessionCertificates(pem);
    },
    fetch: (url, options) =>
      secureFetch(url, { ...options, ca: pinnedPem ?? undefined }),
  };
};

module.exports = {
  createCertificatePin,
  checkUrl,
  configureSessionCertificates,
  createCertificateVerifyProc,
  stringifyJson,
  secureFetch,
};
