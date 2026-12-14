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

/** Re-reads the pin on every check because cert.pem is regenerated each launch. */
const createCertificateVerifyProc =
  (readPinnedPem) =>
  ({ hostname, certificate }, callback) => {
    if (hostname !== 'localhost') {
      callback(CERT_USE_CHROMIUM_RESULT);
      return;
    }

    try {
      const presented = certificateFingerprint(certificate.data);
      const pinned = certificateFingerprint(readPinnedPem());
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

/**
 * Load the self-signed certificate for localhost HTTPS requests
 */
const loadLocalCertificate = () => {
  try {
    const certPath = path.join(paths.dotOperateDirectory, 'ssl', 'cert.pem');
    if (fs.existsSync(certPath)) {
      const cert = fs.readFileSync(certPath);

      // Add the certificate to Node.js's trusted CA store at runtime
      const originalCreateSecureContext = tls.createSecureContext;
      tls.createSecureContext = (options = {}) => {
        const context = originalCreateSecureContext(options);
        context.context.addCACert(cert);
        return context;
      };

      logger.electron('TLS patched to trust local certificate');
    }
  } catch (error) {
    logger.electron(
      `Failed to read local certificate: ${stringifyJson(error)}`,
    );
  }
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
const configureSessionCertificates = () => {
  session.defaultSession.setCertificateVerifyProc(
    createCertificateVerifyProc(() =>
      fs.readFileSync(localCertificatePath(), 'utf-8'),
    ),
  );
};

const secureFetch = async (url, options = {}) => {
  const certPath = localCertificatePath();
  if (!fs.existsSync(certPath)) {
    throw new Error('SSL certificate not found');
  }

  const cert = fs.readFileSync(certPath, 'utf-8');
  const agent = new Agent({
    connect: {
      ca: cert,
      rejectUnauthorized: true,
    },
  });

  const { body } = await request(url, {
    method: options.method || 'GET',
    dispatcher: agent,
    ...options,
  });

  return body;
};

module.exports = {
  certificateFingerprint,
  checkUrl,
  configureSessionCertificates,
  createCertificateVerifyProc,
  loadLocalCertificate,
  stringifyJson,
  secureFetch,
};
