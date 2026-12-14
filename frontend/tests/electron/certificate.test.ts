import fs, { readFileSync } from 'fs';
import { join } from 'path';

import type * as Certificate from '../../../electron/utils/certificate';

// Root-tree dependencies the frontend's install (CI's) lacks.
jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });
jest.mock('electron', () => ({ session: {} }), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), request: jest.fn() }), {
  virtual: true,
});
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const { createCertificateVerifyProc, secureFetch } = jest.requireActual<
  typeof Certificate
>('../../../electron/utils/certificate');
const undici = jest.requireMock('undici');

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name), 'utf-8');
const PINNED = fixture('localhost-cert.pem');
const IMPOSTOR = fixture('other-localhost-cert.pem');

const verify = (
  hostname: string,
  data: string,
  readPinnedPem: () => string = () => PINNED,
) => {
  const callback = jest.fn();
  createCertificateVerifyProc(readPinnedPem)(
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

  it('re-reads cert.pem on every check, following a regenerated cert', () => {
    let current = PINNED;
    const readPinnedPem = () => current;
    expect(verify('localhost', PINNED, readPinnedPem)).toBe(0);

    current = IMPOSTOR;
    expect(verify('localhost', PINNED, readPinnedPem)).toBe(-2);
    expect(verify('localhost', IMPOSTOR, readPinnedPem)).toBe(0);
  });

  it('refuses localhost when cert.pem cannot be read', () => {
    const readPinnedPem = () => {
      throw new Error('ENOENT');
    };
    expect(verify('localhost', PINNED, readPinnedPem)).toBe(-2);
  });

  it('leaves other hosts to Chromium', () => {
    expect(verify('example.com', IMPOSTOR)).toBe(-3);
  });
});

describe('secureFetch', () => {
  afterEach(() => jest.restoreAllMocks());

  it('verifies the middleware against cert.pem only', async () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);
    jest.spyOn(fs, 'readFileSync').mockReturnValue(PINNED);
    undici.request.mockResolvedValue({ body: 'body' });

    await expect(secureFetch('https://localhost:8765/api')).resolves.toBe(
      'body',
    );

    expect(undici.Agent).toHaveBeenCalledWith({
      connect: { ca: PINNED, rejectUnauthorized: true },
    });
  });
});
