import path from 'path';

import {
  buildChildProcessEnv,
  buildEnvFilePath,
  childProcessEnvFrom,
  rpcOverrides,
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

  it("leaves a blank build *_RPC unset, so the middleware's default applies", () => {
    expect(
      buildChildProcessEnv(
        { GNOSIS_RPC: 'https://user', HOME: '/h' },
        { GNOSIS_RPC: '', BASE_RPC: 'https://build' },
      ),
    ).toEqual({ BASE_RPC: 'https://build', HOME: '/h' });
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

describe('rpcOverrides', () => {
  it("keeps only the build file's non-blank *_RPC values", () => {
    expect(
      rpcOverrides({
        GNOSIS_RPC: 'https://build',
        BASE_RPC: '',
        NODE_ENV: 'production',
      }),
    ).toEqual({ GNOSIS_RPC: 'https://build' });
  });
});

describe('buildEnvFilePath', () => {
  it("is the repo-root .env in development, wherever it's run from", () => {
    const cwd = jest.spyOn(process, 'cwd').mockReturnValue('/elsewhere');
    try {
      expect(buildEnvFilePath(false, undefined)).toBe(
        path.resolve(__dirname, '../../../.env'),
      );
    } finally {
      cwd.mockRestore();
    }
  });

  it('is the .env packaged in the resources directory', () => {
    expect(buildEnvFilePath(true, '/app/resources')).toBe(
      path.join('/app/resources', '.env'),
    );
  });
});

describe('childProcessEnvFrom', () => {
  const missingFile = Object.assign(new Error('no such file'), {
    code: 'ENOENT',
  });

  it("drops the user's *_RPC and keeps the build's", () => {
    const reportError = jest.fn();
    expect(
      childProcessEnvFrom(
        { GNOSIS_RPC: 'https://user', BASE_RPC: 'https://user', HOME: '/h' },
        { parsed: { GNOSIS_RPC: 'https://build' } },
        reportError,
      ),
    ).toEqual({ GNOSIS_RPC: 'https://build', HOME: '/h' });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('adds no RPC overrides and reports nothing when the file is missing', () => {
    const reportError = jest.fn();
    expect(
      childProcessEnvFrom(
        { GNOSIS_RPC: 'https://user', HOME: '/h' },
        { parsed: {}, error: missingFile },
        reportError,
      ),
    ).toEqual({ HOME: '/h' });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('reports any other read error', () => {
    const reportError = jest.fn();
    const denied = Object.assign(new Error('permission denied'), {
      code: 'EACCES',
    });
    expect(
      childProcessEnvFrom({ HOME: '/h' }, { error: denied }, reportError),
    ).toEqual({ HOME: '/h' });
    expect(reportError).toHaveBeenCalledWith(denied);
  });
});
