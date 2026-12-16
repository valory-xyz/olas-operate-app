import { parse } from 'dotenv';
import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  buildChildProcessEnv,
  buildEnvFilePath,
  childProcessEnvFrom,
  readBuildRpcOverrides,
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

describe('readBuildRpcOverrides', () => {
  const readFileError = (code: string) => () => {
    throw Object.assign(new Error(code), { code });
  };

  it("returns the file's non-blank *_RPC values", () => {
    const readFile = jest.fn(
      () => 'GNOSIS_RPC=https://build\nBASE_RPC=\nNODE_ENV=production\n',
    );
    expect(readBuildRpcOverrides('/repo/.env', parse, readFile)).toEqual({
      GNOSIS_RPC: 'https://build',
    });
    expect(readFile).toHaveBeenCalledWith('/repo/.env', 'utf8');
  });

  it("ignores a shell *_RPC the file doesn't set", () => {
    const previous = process.env.GNOSIS_RPC;
    process.env.GNOSIS_RPC = 'https://shell';
    try {
      expect(
        readBuildRpcOverrides('/repo/.env', parse, () => 'NODE_ENV=x\n'),
      ).toEqual({});
    } finally {
      if (previous === undefined) delete process.env.GNOSIS_RPC;
      else process.env.GNOSIS_RPC = previous;
    }
  });

  it('returns no overrides when the file is missing', () => {
    expect(
      readBuildRpcOverrides('/repo/.env', parse, readFileError('ENOENT')),
    ).toEqual({});
  });

  it('reads the file from disk by default', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpc-env-'));
    const filePath = path.join(dir, '.env');
    fs.writeFileSync(
      filePath,
      'GNOSIS_RPC=https://build\nBASE_RPC=\nNODE_ENV=production\n',
    );
    try {
      expect(readBuildRpcOverrides(filePath, parse)).toEqual({
        GNOSIS_RPC: 'https://build',
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parses with the same dotenv version as Electron's", () => {
    const dotenvVersion = (packageJson: string) =>
      JSON.parse(fs.readFileSync(packageJson, 'utf8')).dependencies.dotenv;
    expect(dotenvVersion(path.resolve(__dirname, '../../package.json'))).toBe(
      dotenvVersion(path.resolve(__dirname, '../../../package.json')),
    );
  });

  it('throws any other read error', () => {
    expect(() =>
      readBuildRpcOverrides('/repo/.env', parse, readFileError('EACCES')),
    ).toThrow('EACCES');
  });
});
