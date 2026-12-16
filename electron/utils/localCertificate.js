const { pki } = require('node-forge');

const VALIDITY_MS = 365 * 24 * 60 * 60 * 1000;

/** The self-signed localhost certificate and key Pearl writes to .operate/ssl at each launch. */
const createLocalCertificate = () => {
  const keys = pki.rsa.generateKeyPair(2048);
  const cert = pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(
    cert.validity.notBefore.getTime() + VALIDITY_MS,
  );

  const attrs = [
    { name: 'countryName', value: 'CH' },
    { name: 'stateOrProvinceName', value: 'Local' },
    { name: 'localityName', value: 'Local' },
    { name: 'organizationName', value: 'Valory AG' },
    { name: 'commonName', value: 'localhost' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
    { name: 'extKeyUsage', serverAuth: true },
  ]);
  cert.sign(keys.privateKey);

  return {
    keyPem: pki.privateKeyToPem(keys.privateKey),
    certPem: pki.certificateToPem(cert),
  };
};

module.exports = { createLocalCertificate };
