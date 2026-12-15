import fs, { readFileSync } from 'fs';
import { join } from 'path';

import type * as Certificate from '../../../electron/utils/certificate';

// Root-tree dependencies the frontend's install (CI's) lacks.
jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });
jest.mock(
  'electron',
  () => ({
    session: { defaultSession: { setCertificateVerifyProc: jest.fn() } },
  }),
  { virtual: true },
);
jest.mock('undici', () => ({ Agent: jest.fn(), request: jest.fn() }), {
  virtual: true,
});
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const {
  configureSessionCertificates,
  createCertificateVerifyProc,
  createCertificatePin,
  secureFetch,
} = jest.requireActual<typeof Certificate>(
  '../../../electron/utils/certificate',
);
const { session } = jest.requireMock('electron');
const undici = jest.requireMock('undici');

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name), 'utf-8');
const PINNED = fixture('localhost-cert.pem');
const IMPOSTOR = fixture('other-localhost-cert.pem');

const verify = (hostname: string, data: string, pinnedPem = PINNED) => {
  const callback = jest.fn();
  createCertificateVerifyProc(pinnedPem)(
    { hostname, certificate: { data } } as never,
    callback,
  );
  return callback.mock.calls[0][0];
};

describe('createCertificateVerifyProc', () => {
  it('accepts localhost presenting the pinned certificate', () => {
    expect(verify('localhost', PINNED)).toBe(0);
  });

  it('impostor certificate refused', () => {
    expect(verify('localhost', IMPOSTOR)).toBe(-2);
  });

  it('pins the certificate it was given, so a regenerated cert.pem moves the pin', () => {
    expect(verify('localhost', IMPOSTOR, IMPOSTOR)).toBe(0);
    expect(verify('localhost', PINNED, IMPOSTOR)).toBe(-2);
  });

  it('cannot be built from a pinned PEM that does not parse', () => {
    expect(() => createCertificateVerifyProc('not a certificate')).toThrow();
  });

  it('refuses localhost when the presented certificate does not parse', () => {
    expect(verify('localhost', 'not a certificate')).toBe(-2);
  });

  it('leaves other hosts to Chromium', () => {
    expect(verify('example.com', IMPOSTOR)).toBe(-3);
  });
});

describe('secureFetch', () => {
  const givenCertPem = () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);
    const readFileSync = jest.spyOn(fs, 'readFileSync').mockReturnValue(PINNED);
    undici.request.mockResolvedValue({ body: 'body' });
    return { readFileSync };
  };

  afterEach(() => jest.restoreAllMocks());

  beforeEach(() => {
    undici.Agent.mockClear();
    undici.request.mockReset();
    session.defaultSession.setCertificateVerifyProc.mockClear();
  });

  it('verifies the middleware against cert.pem only', async () => {
    givenCertPem();

    await expect(secureFetch('https://localhost:8765/api')).resolves.toBe(
      'body',
    );

    expect(undici.Agent).toHaveBeenCalledWith({
      connect: { ca: PINNED, rejectUnauthorized: true },
    });
  });

  it("reads this launch's .operate/ssl/cert.pem", async () => {
    const { readFileSync } = givenCertPem();

    await secureFetch('https://localhost:8765/api');

    expect(readFileSync).toHaveBeenCalledWith(
      expect.stringMatching(/\.operate[\\/]ssl[\\/]cert\.pem$/),
      'utf-8',
    );
  });

  it('trusts only the certificate it is given, without reading cert.pem', async () => {
    const { readFileSync } = givenCertPem();
    const pinnedAtLaunch = '-----BEGIN CERTIFICATE-----\nLAUNCH\n';

    await secureFetch('https://localhost:8765/shutdown', {
      ca: pinnedAtLaunch,
      headers: { Authorization: 'Bearer x' },
    });

    expect(undici.Agent).toHaveBeenCalledWith({
      connect: { ca: pinnedAtLaunch, rejectUnauthorized: true },
    });
    expect(readFileSync).not.toHaveBeenCalled();
    expect(undici.request.mock.calls[0][1]).not.toHaveProperty('ca');
  });

  it('a certificate pin makes its fetch and the session trust only the pinned certificate', async () => {
    const { readFileSync } = givenCertPem();
    const certificatePin = createCertificatePin();

    await certificatePin.fetch('https://localhost:8765/shutdown', {});
    expect(readFileSync).toHaveBeenCalled();
    expect(
      session.defaultSession.setCertificateVerifyProc,
    ).not.toHaveBeenCalled();

    readFileSync.mockClear();
    certificatePin.pin(PINNED);
    await certificatePin.fetch('https://localhost:8765/shutdown', {});
    expect(undici.Agent).toHaveBeenLastCalledWith({
      connect: { ca: PINNED, rejectUnauthorized: true },
    });
    expect(readFileSync).not.toHaveBeenCalled();

    const verifyProc =
      session.defaultSession.setCertificateVerifyProc.mock.calls.at(-1)[0];
    const callback = jest.fn();
    verifyProc(
      { hostname: 'localhost', certificate: { data: IMPOSTOR } },
      callback,
    );
    expect(callback).toHaveBeenCalledWith(-2);
  });

  it('refuses to fetch without a cert.pem', async () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    await expect(secureFetch('https://localhost:8765/api')).rejects.toThrow(
      'SSL certificate not found',
    );
    expect(undici.request).not.toHaveBeenCalled();
  });

  it('keeps its pinned agent when the caller passes a dispatcher', async () => {
    givenCertPem();
    const otherDispatcher = { name: 'other' };

    await secureFetch('https://localhost:8765/shutdown', {
      method: 'POST',
      dispatcher: otherDispatcher,
    });

    const pinnedAgent = undici.Agent.mock.instances[0];
    const [, options] = undici.request.mock.calls[0];
    expect(options.dispatcher).toBe(pinnedAgent);
    expect(options.method).toBe('POST');
  });
});

describe('configureSessionCertificates', () => {
  afterEach(() => jest.restoreAllMocks());

  it("pins the default session's localhost certificate to the PEM read at launch", () => {
    const readFileSync = jest.spyOn(fs, 'readFileSync');

    configureSessionCertificates(PINNED);

    const proc =
      session.defaultSession.setCertificateVerifyProc.mock.calls.at(-1)[0];
    const accepted = jest.fn();
    proc({ hostname: 'localhost', certificate: { data: PINNED } }, accepted);
    const refused = jest.fn();
    proc({ hostname: 'localhost', certificate: { data: IMPOSTOR } }, refused);

    expect(accepted).toHaveBeenCalledWith(0);
    expect(refused).toHaveBeenCalledWith(-2);
    expect(readFileSync).not.toHaveBeenCalled();
  });
});
