import { X509Certificate } from 'crypto';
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
jest.mock(
  'undici',
  () => ({ Agent: jest.fn(), buildConnector: jest.fn(), request: jest.fn() }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const {
  configureSessionCertificates,
  createCertificateVerifyProc,
  createCertificatePin,
  createPinnedConnect,
  secureFetch,
  secureStatus,
} = jest.requireActual<typeof Certificate>(
  '../../../electron/utils/certificate',
);
const { session } = jest.requireMock('electron');
const undici = jest.requireMock('undici');

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name), 'utf-8');
const PINNED = fixture('localhost-cert.pem');
const IMPOSTOR = fixture('other-localhost-cert.pem');

type Connect = (
  options: Record<string, unknown>,
  callback: (error: Error | null, socket?: unknown) => void,
) => void;

const CONNECT_OPTIONS = {
  hostname: 'localhost',
  port: '8765',
  protocol: 'https:',
};

/** undici's connector, connecting to a server that presents `pem`, or failing with `error`. */
const undiciConnectorYielding = ({
  pem,
  error,
}: {
  pem?: string;
  error?: Error;
}) => {
  const socket = {
    getPeerX509Certificate: () => new X509Certificate(pem ?? PINNED),
    destroy: jest.fn(),
  };
  const connect = jest.fn((_options, callback) =>
    error ? callback(error) : callback(null, socket),
  );
  undici.buildConnector.mockReturnValue(connect);
  return { socket, connect };
};

/** Runs `connect` (from `build`, called after undici's connector is set up) against a server presenting `pem`. */
const connectTo = (build: () => Connect, pem: string) => {
  const { socket, connect: undiciConnect } = undiciConnectorYielding({ pem });
  const connect = build();
  return new Promise<{
    error: Error | null;
    socket?: unknown;
    presented: typeof socket;
    undiciConnect: jest.Mock;
  }>((resolve) =>
    connect(CONNECT_OPTIONS, (error, connected) =>
      resolve({ error, socket: connected, presented: socket, undiciConnect }),
    ),
  );
};

let presentedPem = PINNED;
const socketPresenting = () => ({
  getPeerX509Certificate: () => new X509Certificate(presentedPem),
  destroy: jest.fn(),
});

/** The certificates, of PINNED and IMPOSTOR, the last undici Agent's connect accepts. */
const acceptedByLastAgent = async () => {
  const { connect } = undici.Agent.mock.calls.at(-1)[0];
  const accepted = [];
  for (const [name, pem] of [
    ['PINNED', PINNED],
    ['IMPOSTOR', IMPOSTOR],
  ]) {
    presentedPem = pem;
    const error = await new Promise((resolve) =>
      connect(CONNECT_OPTIONS, (failure: Error | null) => resolve(failure)),
    );
    if (!error) accepted.push(name);
  }
  return accepted;
};

beforeEach(() => {
  undici.buildConnector.mockReset();
  undici.buildConnector.mockReturnValue(
    (_options: unknown, callback: (e: Error | null, s?: unknown) => void) =>
      callback(null, socketPresenting()),
  );
});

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

describe('createPinnedConnect', () => {
  it("uses undici's connector, with its connect timeout and no session reuse", () => {
    createPinnedConnect(PINNED);
    expect(undici.buildConnector).toHaveBeenCalledWith({
      rejectUnauthorized: false,
      maxCachedSessions: 0,
    });
  });

  it('hands undici the socket of a server presenting the pinned certificate', async () => {
    const { error, socket, presented, undiciConnect } = await connectTo(
      () => createPinnedConnect(PINNED),
      PINNED,
    );
    expect(error).toBeNull();
    expect(socket).toBe(presented);
    expect(undiciConnect).toHaveBeenCalledWith(
      CONNECT_OPTIONS,
      expect.any(Function),
    );
  });

  it('refuses and closes a socket that presents no certificate', async () => {
    const { socket } = undiciConnectorYielding({});
    socket.getPeerX509Certificate = () => undefined as never;
    const connect = createPinnedConnect(PINNED);
    const result = await new Promise<{ error: Error | null; socket?: unknown }>(
      (resolve) =>
        connect(CONNECT_OPTIONS, (error, connected) =>
          resolve({ error, socket: connected }),
        ),
    );
    expect(result.error).toMatchObject({ code: 'ERR_CERT_NOT_PINNED' });
    expect(result.socket).toBeUndefined();
    expect(socket.destroy).toHaveBeenCalled();
  });

  it('refuses and closes a socket presenting another certificate', async () => {
    const { error, socket, presented } = await connectTo(
      () => createPinnedConnect(PINNED),
      IMPOSTOR,
    );
    expect(error).toMatchObject({ code: 'ERR_CERT_NOT_PINNED' });
    expect(socket).toBeUndefined();
    expect(presented.destroy).toHaveBeenCalled();
  });

  it("passes on undici's connection error, such as its connect timeout", () => {
    const timedOut = Object.assign(new Error('Connect Timeout Error'), {
      code: 'UND_ERR_CONNECT_TIMEOUT',
    });
    undiciConnectorYielding({ error: timedOut });
    const callback = jest.fn();
    createPinnedConnect(PINNED)(CONNECT_OPTIONS, callback);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toBe(timedOut);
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

    expect(await acceptedByLastAgent()).toEqual(['PINNED']);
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

    await secureFetch('https://localhost:8765/shutdown', {
      pinnedPem: IMPOSTOR,
      headers: { Authorization: 'Bearer x' },
    });

    expect(readFileSync).not.toHaveBeenCalled();
    expect(undici.request.mock.calls[0][1]).not.toHaveProperty('pinnedPem');
    expect(await acceptedByLastAgent()).toEqual(['IMPOSTOR']);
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
    expect(readFileSync).not.toHaveBeenCalled();
    expect(await acceptedByLastAgent()).toEqual(['PINNED']);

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

describe('secureStatus', () => {
  afterEach(() => jest.restoreAllMocks());

  it('resolves to the status and drains the body', async () => {
    const dump = jest.fn().mockResolvedValue(undefined);
    undici.request.mockResolvedValue({ statusCode: 401, body: { dump } });

    await expect(
      secureStatus('https://localhost:8765/api', { pinnedPem: PINNED }),
    ).resolves.toBe(401);
    expect(dump).toHaveBeenCalled();
  });

  it("a certificate pin's status uses the pinned certificate", async () => {
    undici.request.mockResolvedValue({
      statusCode: 200,
      body: { dump: jest.fn() },
    });
    const certificatePin = createCertificatePin();
    certificatePin.pin(IMPOSTOR);

    await certificatePin.status('https://localhost:8765/api');

    expect(await acceptedByLastAgent()).toEqual(['IMPOSTOR']);
  });
});
