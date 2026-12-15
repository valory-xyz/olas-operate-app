import path from 'path';

import {
  buildChildProcessEnv,
  buildEnvFilePath,
} from '../../../electron/utils/childProcessEnv';

describe('buildChildProcessEnv', () => {
  it('drops every *_RPC inherited from the user environment, in any case', () => {
    expect(
      buildChildProcessEnv(
        { GNOSIS_RPC: 'https://user', base_rpc: 'https://user', HOME: '/h' },
        {},
      ),
    ).toEqual({ HOME: '/h' });
  });

  it("passes the build's *_RPC values, over the user's", () => {
    expect(
      buildChildProcessEnv(
        { GNOSIS_RPC: 'https://user', HOME: '/h' },
        { GNOSIS_RPC: 'https://build', NODE_ENV: 'production' },
      ),
    ).toEqual({ GNOSIS_RPC: 'https://build', HOME: '/h' });
  });

  it("takes nothing else from the build's env file", () => {
    expect(
      buildChildProcessEnv({}, { IS_STAGING: 'true', GH_TOKEN: 'x' }),
    ).toEqual({});
  });

  it('matches only names that end in _RPC', () => {
    expect(
      buildChildProcessEnv(
        { GNOSIS_RPC_TIMEOUT: '5' },
        { X_RPC_URL: 'https://build' },
      ),
    ).toEqual({ GNOSIS_RPC_TIMEOUT: '5' });
  });
});

describe('buildEnvFilePath', () => {
  it("is the repo-root .env in development, wherever it's run from", () => {
    expect(buildEnvFilePath(false, undefined)).toBe(
      path.resolve(__dirname, '../../../.env'),
    );
  });

  it('is the .env packaged in the resources directory', () => {
    expect(buildEnvFilePath(true, '/app/resources')).toBe(
      path.join('/app/resources', '.env'),
    );
  });
});
