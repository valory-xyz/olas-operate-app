import { join } from 'path';

import type * as Install from '../../../electron/install';

// The modules `install.js` loads at import; none resolves from `electron/` in CI's frontend-only install.
jest.mock('electron', () => ({ app: { isPackaged: true } }), {
  virtual: true,
});
const mockDotenvConfig = jest.fn();
jest.mock(
  'dotenv',
  () => ({ config: (options: unknown) => mockDotenvConfig(options) }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));
jest.mock('../../../electron/constants', () => ({ paths: {} }));

const RESOURCES = '/app/resources';
// Electron's addition to `process`, absent from Node's types.
const electronProcess = process as NodeJS.Process & { resourcesPath?: string };

/** `Env` as `install.js` builds it at import, with this user env and `.env` read result. */
const loadEnv = (
  userEnv: Record<string, string>,
  buildEnvResult: { parsed?: Record<string, string>; error?: Error },
) => {
  const original = process.env;
  const originalResourcesPath = electronProcess.resourcesPath;
  process.env = { ...original, ...userEnv };
  electronProcess.resourcesPath = RESOURCES;
  mockDotenvConfig.mockReturnValue(buildEnvResult);
  try {
    let env: (typeof Install)['Env'] = {};
    jest.isolateModules(() => {
      env = jest.requireActual<typeof Install>('../../../electron/install').Env;
    });
    return env;
  } finally {
    process.env = original;
    electronProcess.resourcesPath = originalResourcesPath;
  }
};

describe('install Env', () => {
  it("gives the middleware the packaged .env's *_RPC, never the user's", () => {
    const env = loadEnv(
      { GNOSIS_RPC: 'https://user', base_rpc: 'https://user' },
      { parsed: { GNOSIS_RPC: 'https://build' } },
    );

    expect(mockDotenvConfig).toHaveBeenCalledWith({
      path: join(RESOURCES, '.env'),
    });
    expect(env.GNOSIS_RPC).toBe('https://build');
    expect(env).not.toHaveProperty('base_rpc');
  });

  it('passes no *_RPC when the packaged .env is missing', () => {
    const missing = Object.assign(new Error('no such file'), {
      code: 'ENOENT',
    });
    const env = loadEnv(
      { GNOSIS_RPC: 'https://user', base_rpc: 'https://user' },
      { error: missing },
    );

    expect(Object.keys(env).filter((name) => /_RPC$/i.test(name))).toEqual([]);
    expect(env.PYTHONUTF8).toBe('1');
  });
});
