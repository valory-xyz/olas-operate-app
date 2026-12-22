/**
 * @jest-environment node
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import type * as LogsFeature from '../../../electron/features/logs';
import type * as LaunchConfig from '../../../electron/utils/launchConfig';
import { MiddlewareChainMap } from '../../constants/chains';
import { makeMiddlewareService } from '../helpers/factories';
import fakes from './fixtures/redaction_fakes.json';

// The Electron modules `logs.js` loads; neither is installed for the frontend.
jest.mock(
  'electron',
  () => ({
    app: { getVersion: () => '0.0.0' },
    dialog: { showSaveDialog: jest.fn() },
    ipcMain: { handle: jest.fn() },
  }),
  {
    virtual: true,
  },
);
jest.mock(
  'adm-zip',
  () => jest.fn(() => ({ addLocalFile: jest.fn(), writeZip: jest.fn() })),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));
const mockRoot = mkdtempSync(join(tmpdir(), 'pearl-export-'));
jest.mock('../../../electron/constants', () => ({
  isMac: false,
  paths: {
    dotOperateDirectory: mockRoot,
    servicesDir: join(mockRoot, 'services'),
    osPearlTempDir: join(mockRoot, 'tmp'),
    bridgeDirectory: join(mockRoot, 'bridge'),
    agentRunnerLogFile: join(mockRoot, 'agent_runner.log'),
    tmLogFile: join(mockRoot, 'tm.log'),
    nextLogFile: join(mockRoot, 'next.log'),
    electronLogFile: join(mockRoot, 'electron.log'),
  },
}));

const { createLaunchTokenUses } = jest.requireActual<typeof LaunchConfig>(
  '../../../electron/utils/launchConfig',
);

const ONE_MB = 1024 * 1024;
const exportDir = join(mockRoot, 'tmp');

/** A fresh `logs.js`, so a launch token held by one test is not held in the next. */
const loadLogs = () => {
  let logs: typeof LogsFeature | undefined;
  jest.isolateModules(() => {
    logs = jest.requireActual<typeof LogsFeature>(
      '../../../electron/features/logs',
    );
  });
  return logs as typeof LogsFeature;
};

const writeLog = (relativePath: string, content: string) => {
  const filePath = join(mockRoot, relativePath);
  mkdirSync(join(filePath, '..'), { recursive: true });
  writeFileSync(filePath, content);
  return filePath;
};

const exported = (name: string) => readFileSync(join(exportDir, name), 'utf-8');

const exportedFiles = () =>
  Object.fromEntries(
    readdirSync(exportDir).map((name) => [name, exported(name)]),
  );

const serviceWithEnv = (envVariables: Record<string, object>) => ({
  services: {
    services: [
      makeMiddlewareService(MiddlewareChainMap.GNOSIS, {
        service_config_id: 'sc-1',
        env_variables: envVariables as never,
      }),
    ],
  },
});

/** A service's `config.json` on disk, as the middleware writes it. */
const writeServiceConfig = (
  serviceDirName: string,
  envVariables: Record<string, object>,
) =>
  writeLog(
    `services/${serviceDirName}/config.json`,
    JSON.stringify({ env_variables: envVariables }),
  );

beforeEach(() => {
  rmSync(mockRoot, { recursive: true, force: true });
  mkdirSync(join(mockRoot, 'services'), { recursive: true });
});
afterAll(() => rmSync(mockRoot, { recursive: true, force: true }));

describe('log export redaction', () => {
  it.each([false, true])(
    'redacts a seed phrase in cli.log in both exports (support: %s)',
    (forSupport) => {
      writeLog('cli.log', `restored ${fakes.seedPhrase}\n`);

      loadLogs().prepareLogsForDebug({}, forSupport);

      expect(exported('cli.log')).toBe('restored [REDACTED:seed_phrase]\n');
    },
  );

  it('redacts labelled private key', () => {
    writeLog('agent_runner.log', `${fakes.labelledPrivateKey}\n`);

    loadLogs().prepareLogsForDebug({}, false);

    expect(exported('agent_runner.log')).toBe(
      'private_key=[REDACTED:private_key]\n',
    );
  });

  it('keeps tx hashes and addresses', () => {
    const bridge = JSON.stringify({ tx: fakes.txHash, to: fakes.address });
    writeLog('bridge/bridge.json', bridge);

    loadLogs().prepareLogsForDebug({}, false);

    expect(exported('bridge.json')).toBe(bridge);
  });

  it('redacts user env value in every file', () => {
    writeLog(
      'services/sc-1/deployment/agent/log.txt',
      `calling model with ${fakes.userEnvValue}\n`,
    );
    writeLog('electron.log', `env ${fakes.userEnvValue}\n`);

    loadLogs().prepareLogsForDebug(
      {
        debugData: serviceWithEnv({
          GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
        }),
      },
      false,
    );

    const files = exportedFiles();
    Object.values(files).forEach((content) =>
      expect(content).not.toContain(fakes.userEnvValue),
    );
    expect(files['sc-1_agent.log']).toBe(
      'calling model with [REDACTED:env:GENAI_API_KEY]\n',
    );
  });

  it.each([
    ['no debug data', {}],
    ['services loading', { debugData: { services: null } }],
    [
      'no services fetched',
      { debugData: { services: { services: 'undefined' } } },
    ],
  ])(
    'redacts user env values from config.json with %s',
    (_, data: Parameters<typeof LogsFeature.prepareLogsForDebug>[0]) => {
      writeServiceConfig('sc-1', {
        GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
        SERVICE_ID: { value: 'fixed-value-0001', provision_type: 'fixed' },
      });
      writeLog(
        'services/sc-1/deployment/agent/log.txt',
        `key ${fakes.userEnvValue} id fixed-value-0001\n`,
      );
      writeLog('electron.log', `env ${fakes.userEnvValue}\n`);

      loadLogs().prepareLogsForDebug(data, true);

      expect(exported('sc-1_agent.log')).toBe(
        'key [REDACTED:env:GENAI_API_KEY] id fixed-value-0001\n',
      );
      expect(exported('electron.log')).toBe(
        'env [REDACTED:env:GENAI_API_KEY]\n',
      );
    },
  );

  it('holds user env values from debug data and from config.json together', () => {
    writeServiceConfig('sc-2', {
      OTHER_API_KEY: { value: fakes.otherUserEnvValue, provision_type: 'user' },
    });
    writeLog(
      'electron.log',
      `env ${fakes.userEnvValue} ${fakes.otherUserEnvValue}\n`,
    );

    loadLogs().prepareLogsForDebug(
      {
        debugData: serviceWithEnv({
          GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
        }),
      },
      true,
    );

    expect(exported('electron.log')).toBe(
      'env [REDACTED:env:GENAI_API_KEY] [REDACTED:env:OTHER_API_KEY]\n',
    );
  });

  const loadLogsAndLogger = () => {
    let logs: typeof LogsFeature | undefined;
    let logger: { electron: jest.Mock } | undefined;
    jest.isolateModules(() => {
      logs = jest.requireActual<typeof LogsFeature>(
        '../../../electron/features/logs',
      );
      logger = jest.requireMock('../../../electron/logger').logger;
    });
    return {
      logs: logs as typeof LogsFeature,
      logged: () =>
        (logger as { electron: jest.Mock }).electron.mock.calls.map(
          ([message]) => String(message),
        ),
    };
  };

  it('skips an unreadable config.json, logs only its error code or class name, and still reads the others', () => {
    writeLog('services/sc-1/config.json', `{"broken": "${fakes.launchToken}`);
    mkdirSync(join(mockRoot, 'services/sc-2/config.json'), {
      recursive: true,
    });
    writeServiceConfig('sc-3', {
      GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
    });
    writeLog('electron.log', `env ${fakes.userEnvValue}\n`);
    const { logs, logged } = loadLogsAndLogger();

    logs.prepareLogsForDebug({}, true);

    expect(exported('electron.log')).toBe('env [REDACTED:env:GENAI_API_KEY]\n');
    expect(logged()).toEqual(
      expect.arrayContaining([
        'Could not read sc-1/config.json for redaction: SyntaxError',
        'Could not read sc-2/config.json for redaction: EISDIR',
      ]),
    );
    expect(logged().join('\n')).not.toContain(fakes.launchToken);
    expect(exported('redaction_report.txt')).toBe(
      [
        'sc-1/config.json: unreadable',
        'sc-1: env_values_not_held',
        'sc-2/config.json: unreadable',
        'sc-2: env_values_not_held',
        '',
      ].join('\n'),
    );
  });

  it('does not report env values as not held for an unreadable config of a service the renderer sent', () => {
    writeLog('services/sc-1/config.json', '{"broken": ');

    loadLogs().prepareLogsForDebug(
      {
        debugData: serviceWithEnv({
          GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
        }),
      },
      true,
    );

    expect(exported('redaction_report.txt')).toBe(
      'sc-1/config.json: unreadable\n',
    );
  });

  it('reports nothing when there is no services folder or a service has no config', () => {
    rmSync(join(mockRoot, 'services'), { recursive: true, force: true });
    loadLogs().prepareLogsForDebug({}, true);
    expect(existsSync(join(exportDir, 'redaction_report.txt'))).toBe(false);

    writeLog('services/.DS_Store', 'x');
    mkdirSync(join(mockRoot, 'services/sc-1'), { recursive: true });
    loadLogs().prepareLogsForDebug({}, true);
    expect(existsSync(join(exportDir, 'redaction_report.txt'))).toBe(false);
  });

  it('reports a services folder it cannot list', () => {
    rmSync(join(mockRoot, 'services'), { recursive: true, force: true });
    writeLog('services', 'not a folder');
    const { logs, logged } = loadLogsAndLogger();

    logs.prepareLogsForDebug({}, true);

    expect(exported('redaction_report.txt')).toBe('services: unreadable\n');
    expect(logged()).toContain(
      'Could not read services for redaction: ENOTDIR',
    );
  });

  it('logs a services folder it cannot list by error code, never its message', () => {
    rmSync(join(mockRoot, 'services'), { recursive: true, force: true });
    writeLog('services', 'not a folder');
    const { logs, logged } = loadLogsAndLogger();

    logs.prepareLogsForDebug({}, true);

    expect(logged()).toContain(
      'Left services out of the log export: unreadable (ENOTDIR)',
    );
    expect(logged().join('\n')).not.toContain(mockRoot);
  });

  /** Makes `fs[method]` throw `code`, with a message naming the target, for every target `shouldFail` picks. */
  const failFsCall = (
    method: 'statSync' | 'readdirSync',
    code: string,
    shouldFail: (target: string) => boolean,
  ) => {
    const fs = jest.requireActual('fs');
    const realCall = fs[method];
    return jest.spyOn(fs, method).mockImplementation((target, ...rest) => {
      if (shouldFail(String(target))) {
        throw Object.assign(new Error(`${code}: denied, '${target}'`), {
          code,
        });
      }
      return realCall(target, ...rest);
    });
  };

  it.each([
    ['its folder cannot be inspected', false, 'statSync' as const],
    ['its folder cannot be inspected', true, 'statSync' as const],
    ['its folder cannot be listed', false, 'readdirSync' as const],
  ])(
    'exports the other service when the first one fails because %s, and names it in the report (support: %s)',
    (_, forSupport, method) => {
      ['sc-1', 'sc-2'].forEach((name) => {
        writeLog(`services/${name}/deployment/agent/log.txt`, `${name} now\n`);
        writeLog(`services/${name}/prev_log.txt`, `${name} before\n`);
      });
      // Fails the first service listed, so the other one is exported after it.
      const [failed, other] = readdirSync(join(mockRoot, 'services'));
      const spy = failFsCall(
        method,
        'EACCES',
        (target) => target === join(mockRoot, 'services', failed),
      );
      const { logs, logged } = loadLogsAndLogger();
      try {
        logs.prepareLogsForDebug({}, forSupport);
      } finally {
        spy.mockRestore();
      }

      expect(exported(`${other}_agent.log`)).toBe(`${other} now\n`);
      const prevName = `${other}_prev_agent.log`;
      expect(
        existsSync(join(exportDir, prevName)) ? exported(prevName) : null,
      ).toBe(forSupport ? null : `${other} before\n`);
      expect(exported('redaction_report.txt')).toBe(`${failed}: unreadable\n`);
      expect(logged()).toContain(
        `Left ${failed} out of the log export: unreadable (EACCES)`,
      );
      expect(logged().join('\n')).not.toContain(mockRoot);
    },
  );

  it('reports a config.json it may not read', () => {
    writeServiceConfig('sc-1', {
      GENAI_API_KEY: { value: fakes.userEnvValue, provision_type: 'user' },
    });
    const fs = jest.requireActual('fs');
    const realReadFileSync = fs.readFileSync;
    const readSpy = jest
      .spyOn(fs, 'readFileSync')
      .mockImplementation((target, ...rest) => {
        if (String(target).endsWith('config.json')) {
          throw Object.assign(new Error('denied'), { code: 'EACCES' });
        }
        return realReadFileSync(target, ...rest);
      });
    try {
      const { logs, logged } = loadLogsAndLogger();
      logs.prepareLogsForDebug({}, true);
      expect(logged()).toContain(
        'Could not read sc-1/config.json for redaction: EACCES',
      );
    } finally {
      readSpy.mockRestore();
    }
    expect(exported('redaction_report.txt')).toBe(
      'sc-1/config.json: unreadable\nsc-1: env_values_not_held\n',
    );
  });

  it('short env value only after its name', () => {
    writeLog('electron.log', 'USE_X402=true healthy: true\n');

    loadLogs().prepareLogsForDebug(
      {
        debugData: serviceWithEnv({
          USE_X402: { value: fakes.shortUserEnvValue, provision_type: 'user' },
        }),
      },
      false,
    );

    expect(exported('electron.log')).toBe(
      'USE_X402=[REDACTED:env:USE_X402] healthy: true\n',
    );
  });

  it('redacts launch token', () => {
    writeLog('electron.log', `request with ${fakes.launchToken}\n`);
    const logs = loadLogs();

    createLaunchTokenUses({
      stop: jest.fn(),
      holdForLogExports: logs.holdLaunchTokenForExports,
      token: fakes.launchToken,
    });
    logs.prepareLogsForDebug({}, false);

    expect(exported('electron.log')).toBe('request with [REDACTED:token]\n');
  });

  it('os_info goes through redactor', () => {
    const logs = loadLogs();
    // Holding a word os_info.txt always carries shows the redactor ran on it.
    logs.holdLaunchTokenForExports('OS Platform');
    logs.prepareLogsForDebug({}, false);

    expect(exported('os_info.txt')).toContain('[REDACTED:token]:');
    expect(exported('os_info.txt')).not.toContain('OS Platform');
  });

  it('both exports redact the same', () => {
    const lines = [
      `restored ${fakes.seedPhrase}`,
      `jwt ${fakes.jwt}`,
      `tx ${fakes.txHash}`,
    ].join('\n');
    writeLog('cli.log', lines);
    writeLog('electron.log', lines);

    loadLogs().prepareLogsForDebug({}, false);
    const saved = exportedFiles();
    loadLogs().prepareLogsForDebug({}, true);
    const support = exportedFiles();

    expect(support['cli.log']).toBe(saved['cli.log']);
    expect(support['electron.log']).toBe(saved['electron.log']);
    expect(saved['cli.log']).not.toContain(fakes.jwt);
  });

  it('debug data env allowlist', () => {
    loadLogs().prepareLogsForDebug(
      {
        debugData: serviceWithEnv({
          SERVICE_ID: { value: '42', provision_type: 'computed' },
          SOME_NEW_VAR: { value: 'fixed-value', provision_type: 'fixed' },
          MECH_TOOL: { value: 'prediction-online', provision_type: 'fixed' },
          STAKING_CONTRACT_ADDRESS: {
            value: fakes.address,
            provision_type: 'user',
          },
        }),
      },
      false,
    );

    const envVariables = JSON.parse(exported('debug_data.json')).services
      .services[0].env_variables;
    expect(envVariables.SERVICE_ID.value).toBe('42');
    expect(envVariables.MECH_TOOL.value).toBe('prediction-online');
    expect(envVariables.SOME_NEW_VAR.value).toBe('[REDACTED:env:SOME_NEW_VAR]');
    expect(envVariables.STAKING_CONTRACT_ADDRESS.value).toBe(
      '[REDACTED:env:STAKING_CONTRACT_ADDRESS]',
    );
  });

  it('shows env values only for the safe env names', () => {
    expect([...loadLogs().SAFE_ENV_NAMES].sort()).toEqual(
      [
        'STAKING_CONTRACT_ADDRESS',
        'STAKING_TOKEN_CONTRACT_ADDRESS',
        'ACTIVITY_CHECKER_CONTRACT_ADDRESS',
        'STAKING_ACTIVITY_CHECKER_CONTRACT_ADDRESS',
        'MECH_ACTIVITY_CHECKER_CONTRACT',
        'MECH_CONTRACT_ADDRESS',
        'MECH_MARKETPLACE_CONFIG',
        'SAFE_CONTRACT_ADDRESSES',
        'SERVICE_ID',
        'ALLOWED_CHAINS',
        'TARGET_INVESTMENT_CHAINS',
        'USE_MECH_MARKETPLACE',
        'USE_MECH_FACILITATOR',
        'USE_MECH_ANALYTICS',
        'DISABLE_TRADING',
        'ENABLE_MULTI_BETS_FALLBACK',
        'MECH_TOOL',
        'MECH_REQUEST_PRICE',
        'SELECTED_STRATEGIES',
        'FUND_REQUIREMENTS',
        'MIN_SWAP_AMOUNT_THRESHOLD',
        'AIRDROP_STARTED',
      ].sort(),
    );
  });

  const saveHandler = (channel: string) => {
    let handle: jest.Mock | undefined;
    let dialog: { showSaveDialog: jest.Mock } | undefined;
    let AdmZip: jest.Mock | undefined;
    let logger: { electron: jest.Mock } | undefined;
    jest.isolateModules(() => {
      jest.requireActual('../../../electron/features/logs');
      const electron = jest.requireMock('electron');
      handle = electron.ipcMain.handle;
      dialog = electron.dialog;
      AdmZip = jest.requireMock<jest.Mock>('adm-zip');
      logger = jest.requireMock('../../../electron/logger').logger;
    });
    const [, handler] = (handle as jest.Mock).mock.calls
      .filter(([name]) => name === channel)
      .at(-1);
    return {
      handler,
      dialog: dialog as { showSaveDialog: jest.Mock },
      AdmZip: AdmZip as jest.Mock,
      logged: () =>
        (logger as { electron: jest.Mock }).electron.mock.calls.map(
          ([message]) => String(message),
        ),
    };
  };

  /** Makes every write `shouldFail` picks throw `ENOSPC`, after a partial write when asked; by default, fails the whole export. */
  const failExportWrites = (
    message: string,
    shouldFail = (target: string) =>
      target.endsWith('os_info.txt') || target.endsWith('redaction_report.txt'),
    writePartial = false,
  ) => {
    const fs = jest.requireActual('fs');
    const realWriteFileSync = fs.writeFileSync;
    return jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation((target, ...rest) => {
        if (shouldFail(String(target))) {
          if (writePartial) realWriteFileSync(target, 'half of it');
          throw Object.assign(new Error(message), { code: 'ENOSPC' });
        }
        return realWriteFileSync(target, ...rest);
      });
  };

  /** Makes `fs[method]` throw `code` for every target `shouldFail` picks. */
  const failRemoval = (
    code: string,
    shouldFail: (target: string) => boolean,
    method: 'rmSync' | 'unlinkSync' = 'rmSync',
  ) => {
    const fs = jest.requireActual('fs');
    const realRemove = fs[method];
    return jest.spyOn(fs, method).mockImplementation((target, options) => {
      if (shouldFail(String(target))) {
        throw Object.assign(new Error('cannot remove'), { code });
      }
      return realRemove(target, options);
    });
  };

  it.each(['save-logs', 'save-logs-for-support'])(
    '%s fails visibly when the logs folder is missing',
    async (channel) => {
      const { handler, dialog } = saveHandler(channel);
      rmSync(mockRoot, { recursive: true, force: true });

      await expect(handler({}, {})).resolves.toEqual({ success: false });
      expect(dialog.showSaveDialog).not.toHaveBeenCalled();
    },
  );

  /** The real `adm-zip`, at the version the app ships. */
  const RealAdmZip = jest.requireActual<
    new (zipPath?: string) => {
      getEntries: () => { entryName: string; getData: () => Buffer }[];
    }
  >('adm-zip');

  /** Each entry of the zip at `zipPath`, by name, as text. */
  const zipEntries = (zipPath: string): Record<string, string> =>
    Object.fromEntries(
      new RealAdmZip(zipPath)
        .getEntries()
        .map((entry) => [entry.entryName, entry.getData().toString('utf-8')]),
    );

  it.each(['save-logs', 'save-logs-for-support'])(
    '%s writes a real zip holding only the redacted export files',
    async (channel) => {
      const privateKeyHex = fakes.labelledPrivateKey.split('=0x')[1];
      writeLog('cli.log', `restored ${fakes.seedPhrase}\n`);
      writeLog('electron.log', `${fakes.labelledPrivateKey}\n`);
      writeLog(
        'services/sc-1/deployment/agent/log.txt',
        `calling model with ${fakes.userEnvValue}\n`,
      );
      const savedZip = join(mockRoot, 'saved', 'pearl_logs.zip');
      mkdirSync(join(mockRoot, 'saved'));
      const { handler, dialog, AdmZip } = saveHandler(channel);
      AdmZip.mockImplementation(() => new RealAdmZip());
      dialog.showSaveDialog.mockResolvedValue({ filePath: savedZip });

      const result = await handler(
        {},
        {
          debugData: serviceWithEnv({
            GENAI_API_KEY: {
              value: fakes.userEnvValue,
              provision_type: 'user',
            },
          }),
        },
      );

      expect(result.success).toBe(true);
      const entries = zipEntries(
        channel === 'save-logs' ? savedZip : result.filePath,
      );
      expect(Object.keys(entries)).toEqual(
        expect.arrayContaining([
          'cli.log',
          'electron.log',
          'sc-1_agent.log',
          'os_info.txt',
        ]),
      );
      Object.entries(entries).forEach(([name, content]) => {
        expect(name).not.toMatch(/[\\/]/);
        expect(content).not.toContain(fakes.seedPhrase);
        expect(content).not.toContain(privateKeyHex);
        expect(content).not.toContain(fakes.userEnvValue);
      });
      expect(entries['cli.log']).toBe('restored [REDACTED:seed_phrase]\n');
      expect(entries['sc-1_agent.log']).toBe(
        'calling model with [REDACTED:env:GENAI_API_KEY]\n',
      );
    },
  );

  it('fails the export visibly when a leftover file cannot be removed', async () => {
    writeLog('tmp/stale.log', 'left over');
    const { handler } = saveHandler('save-logs-for-support');
    const unlinkSpy = failRemoval(
      'EACCES',
      (target) => target.endsWith('stale.log'),
      'unlinkSync',
    );
    try {
      await expect(handler({}, {})).resolves.toEqual({ success: false });
    } finally {
      unlinkSpy.mockRestore();
    }
  });

  it('finishes the export when a leftover file is already gone', async () => {
    writeLog('tmp/stale.log', 'left over');
    writeLog('electron.log', 'line\n');
    const { handler } = saveHandler('save-logs-for-support');
    const unlinkSpy = failRemoval(
      'ENOENT',
      (target) => target.endsWith('stale.log'),
      'unlinkSync',
    );
    try {
      await expect(handler({}, {})).resolves.toMatchObject({ success: true });
    } finally {
      unlinkSpy.mockRestore();
    }
  });

  it('saves the zip when a partial file and the export folder cannot be removed', async () => {
    const { handler, dialog, logged } = saveHandler('save-logs');
    const savedPath = join(mockRoot, 'saved', 'pearl_logs.zip');
    dialog.showSaveDialog.mockResolvedValueOnce({ filePath: savedPath });
    const writeSpy = failExportWrites(
      'no space',
      (target) => target.endsWith('os_info.txt'),
      true,
    );
    const rmSpy = failRemoval(
      'EBUSY',
      (target) => target.endsWith('os_info.txt') || target === exportDir,
    );
    try {
      await expect(handler({}, {})).resolves.toEqual({
        success: true,
        dirPath: join(mockRoot, 'saved'),
      });
    } finally {
      writeSpy.mockRestore();
      rmSpy.mockRestore();
    }
    expect(logged()).toContain('Could not clear the log export folder (EBUSY)');
  });

  it.each([
    ['the save dialog fails', 'EPERM'],
    ['the zip cannot be written', 'EACCES'],
  ])(
    'fails visibly and clears the export folder when %s',
    async (failure, code) => {
      writeLog('electron.log', 'line\n');
      const { handler, dialog, AdmZip, logged } = saveHandler('save-logs');
      const error = Object.assign(
        new Error('fake-save-failure\n    at fake-frame-like-line'),
        { code },
      );
      if (failure === 'the save dialog fails') {
        dialog.showSaveDialog.mockRejectedValueOnce(error);
      } else {
        dialog.showSaveDialog.mockResolvedValueOnce({
          filePath: join(mockRoot, 'read-only', 'pearl_logs.zip'),
        });
        AdmZip.mockImplementationOnce(() => ({
          addLocalFile: jest.fn(),
          writeZip: () => {
            throw error;
          },
        }));
      }

      await expect(handler({}, {})).resolves.toEqual({ success: false });

      expect(existsSync(exportDir)).toBe(false);
      const saveFailure = logged().find((message) =>
        message.startsWith(`Could not save the log export (${code})\n`),
      );
      expect(saveFailure).toContain(
        String(error.stack)
          .slice(String(error).length)
          .split('\n')
          .find((line) => /^\s+at /.test(line))
          ?.trim(),
      );
      expect(logged().join('\n')).not.toMatch(
        /fake-save-failure|fake-frame-like-line/,
      );
    },
  );

  const stackFrameCases: [string, () => Error, string][] = [
    [
      'whose stack does not start with its message',
      () => {
        const error = new Error('changed');
        error.stack =
          'Error: original\n    at fake-frame-like-line\n    at f (x.js:1:1)';
        return error;
      },
      '    (stack frames withheld)',
    ],
    [
      'whose toString throws',
      () => {
        const error = new Error('fake-frame-like-line');
        error.toString = () => {
          throw new Error('no string');
        };
        return error;
      },
      '    (stack frames withheld)',
    ],
    [
      'whose stack is not a string',
      () =>
        Object.assign(new Error('fake-frame-like-line'), {
          stack: 42 as unknown as string,
        }),
      '',
    ],
  ];

  it.each(stackFrameCases)(
    'logs no frame of an error %s, and still answers',
    async (_, makeError, frames) => {
      writeLog('electron.log', 'line\n');
      const { handler, dialog, logged } = saveHandler('save-logs');
      dialog.showSaveDialog.mockRejectedValueOnce(
        Object.assign(makeError(), { code: 'EPERM' }),
      );

      await expect(handler({}, {})).resolves.toEqual({ success: false });

      expect(logged()).toContain(
        `Could not save the log export (EPERM)\n${frames}`,
      );
      expect(logged().join('\n')).not.toContain('fake-frame-like-line');
    },
  );

  it('saves nothing and clears the export folder when the save dialog is cancelled', async () => {
    writeLog('electron.log', 'line\n');
    const { handler, dialog, AdmZip, logged } = saveHandler('save-logs');
    dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: true,
      filePath: '',
    });

    await expect(handler({}, {})).resolves.toEqual({ success: false });

    expect(existsSync(exportDir)).toBe(false);
    expect(
      logged().some((message) =>
        message.startsWith('Could not save the log export'),
      ),
    ).toBe(false);
    AdmZip.mock.results.forEach(({ value }) =>
      expect(value.writeZip).not.toHaveBeenCalled(),
    );
    expect(AdmZip).toHaveBeenCalled();
  });

  it('removes the support zips when the export folder cannot be cleared', async () => {
    writeLog('tmp/support-logs/pearl_logs.zip', 'zip');
    const { handler, logged } = saveHandler('cleanup-support-logs');
    const rmSpy = failRemoval('EBUSY', (target) => target === exportDir);
    try {
      await expect(handler()).resolves.toEqual({ success: true });
    } finally {
      rmSpy.mockRestore();
    }
    expect(existsSync(join(exportDir, 'support-logs', 'pearl_logs.zip'))).toBe(
      false,
    );
    expect(logged()).toContain('Could not clear the log export folder (EBUSY)');
  });

  it.each(['the support folder cannot be made', 'the zip cannot be written'])(
    'save-logs-for-support fails visibly and clears the export folder when %s',
    async (failure) => {
      writeLog('electron.log', 'line\n');
      const { handler, AdmZip, logged } = saveHandler('save-logs-for-support');
      const error = Object.assign(
        new Error(`EACCES: denied, '${join(exportDir, 'support-logs')}'`),
        { code: 'EACCES' },
      );
      const fs = jest.requireActual('fs');
      const realMkdirSync = fs.mkdirSync;
      const mkdirSpy = jest
        .spyOn(fs, 'mkdirSync')
        .mockImplementation((target, options) => {
          if (
            failure === 'the support folder cannot be made' &&
            String(target).endsWith('support-logs')
          ) {
            throw error;
          }
          return realMkdirSync(target, options);
        });
      AdmZip.mockImplementationOnce(() => ({
        addLocalFile: jest.fn(),
        writeZip: () => {
          throw error;
        },
      }));
      try {
        await expect(handler({}, {})).resolves.toEqual({ success: false });
      } finally {
        mkdirSpy.mockRestore();
      }

      expect(existsSync(exportDir)).toBe(false);
      expect(
        logged().some((message) =>
          message.startsWith(
            'Could not save the log export for support (EACCES)\n',
          ),
        ),
      ).toBe(true);
      expect(logged().join('\n')).not.toContain(mockRoot);
    },
  );

  it.each([
    ['save-logs', { filePath: join(mockRoot, 'saved', 'pearl_logs.zip') }],
    ['save-logs-for-support', undefined],
  ])('%s zips only files from the export folder', async (channel, saveAs) => {
    writeLog('electron.log', 'line\n');
    writeLog('cli.log', 'cli line\n');
    writeLog('services/sc-1/deployment/agent/log.txt', 'agent line\n');
    writeLog('services/sc-1/deployment/agent/ocb/ocb.log', 'ocb line\n');
    const { handler, dialog, AdmZip } = saveHandler(channel);
    if (saveAs) dialog.showSaveDialog.mockResolvedValueOnce(saveAs);

    await expect(handler({}, {})).resolves.toMatchObject({ success: true });

    const [zip] = AdmZip.mock.results.map(({ value }) => value);
    const zipped = zip.addLocalFile.mock.calls.map(([file]: [string]) => file);
    expect(zipped).toEqual(
      expect.arrayContaining([
        join(exportDir, 'electron.log'),
        join(exportDir, 'sc-1_agent.log'),
        join(exportDir, 'sc-1_ocb.log'),
      ]),
    );
    zipped.forEach((file: string) => expect(join(file, '..')).toBe(exportDir));
    expect(Object.keys(zip).sort()).toEqual(['addLocalFile', 'writeZip']);
  });

  it('logs a support log cleanup failure by error code, never its message', async () => {
    writeLog('tmp/support-logs/pearl_logs.zip', 'zip');
    const { handler, logged } = saveHandler('cleanup-support-logs');
    const supportLogsDir = join(exportDir, 'support-logs');
    const rmSpy = failRemoval('EBUSY', (target) =>
      [exportDir, supportLogsDir].includes(target),
    );
    const unlinkSpy = failRemoval(
      'EPERM',
      (target) => target.endsWith('pearl_logs.zip'),
      'unlinkSync',
    );
    try {
      await expect(handler()).resolves.toEqual({ success: true });
    } finally {
      rmSpy.mockRestore();
      unlinkSpy.mockRestore();
    }
    expect(logged()).toEqual(
      expect.arrayContaining([
        'Failed to delete Support log file pearl_logs.zip (EPERM)',
        'Could not remove Support logs directory (EBUSY)',
      ]),
    );
    expect(logged().join('\n')).not.toContain('cannot remove');
  });

  it('returns a support log cleanup failure by error code, never its message', async () => {
    const { handler, logged } = saveHandler('cleanup-support-logs');
    const fs = jest.requireActual('fs');
    const realExistsSync = fs.existsSync;
    const existsSpy = jest
      .spyOn(fs, 'existsSync')
      .mockImplementation((target, ...rest) => {
        if (String(target).endsWith('support-logs')) {
          throw Object.assign(new Error(`EACCES: denied, '${mockRoot}'`), {
            code: 'EACCES',
          });
        }
        return realExistsSync(target, ...rest);
      });
    try {
      await expect(handler()).resolves.toEqual({
        success: false,
        error: 'EACCES',
      });
    } finally {
      existsSpy.mockRestore();
    }
    expect(logged()).toContain('Error cleaning up Support logs (EACCES)');
  });

  it('logs a file it cannot read for upload by error code, never its message', async () => {
    const { handler, logged } = saveHandler('read-file');

    await expect(handler({}, mockRoot)).resolves.toEqual({ success: false });
    expect(logged()).toEqual(['Error reading file (EISDIR)']);
  });

  it('logs a log tail it cannot read by error code, never its message, and exports the log whole', () => {
    writeLog('electron.log', `${'x'.repeat(ONE_MB)}\nlast line\n`);
    const fs = jest.requireActual('fs');
    const realOpenSync = fs.openSync;
    const openSpy = jest
      .spyOn(fs, 'openSync')
      .mockImplementation((target, ...rest) => {
        if (String(target).endsWith('electron.log')) {
          throw Object.assign(new Error(`EMFILE: too many, '${mockRoot}'`), {
            code: 'EMFILE',
          });
        }
        return realOpenSync(target, ...rest);
      });
    const { logs, logged } = loadLogsAndLogger();
    try {
      logs.prepareLogsForDebug({}, true);
    } finally {
      openSpy.mockRestore();
    }

    expect(exported('electron.log')).toBe(`${'x'.repeat(ONE_MB)}\nlast line\n`);
    expect(logged()).toContain(
      'Could not read the tail of electron.log, reading it whole (EMFILE)',
    );
    expect(logged().join('\n')).not.toContain(mockRoot);
  });

  it('clears the export folder when an export fails', async () => {
    writeLog('electron.log', 'line\n');
    const { handler } = saveHandler('save-logs-for-support');
    const writeSpy = failExportWrites('no space');
    try {
      await expect(handler({}, {})).resolves.toEqual({ success: false });
    } finally {
      writeSpy.mockRestore();
    }
    expect(existsSync(exportDir)).toBe(false);
  });

  it('logs a failed export by error code, never its message', async () => {
    writeLog('electron.log', 'line\n');
    const { handler, logged } = saveHandler('save-logs-for-support');
    const writeSpy = failExportWrites(`full: ${fakes.launchToken}`);
    try {
      await handler({}, {});
    } finally {
      writeSpy.mockRestore();
    }
    expect(
      logged().some((message) =>
        message.startsWith('Log export failed (ENOSPC)'),
      ),
    ).toBe(true);
    expect(logged().join('\n')).not.toContain(fakes.launchToken);
  });

  it('removes leftover files and links but keeps folders', () => {
    writeLog('tmp/support-logs/pearl_logs.zip', 'zip');
    writeLog('tmp/stale.log', 'left over');
    symlinkSync(join(mockRoot, 'missing-target'), join(exportDir, 'dangling'));
    writeLog('linked-folder/kept.txt', 'kept');
    symlinkSync(
      join(mockRoot, 'linked-folder'),
      join(exportDir, 'folder-link'),
    );

    loadLogs().prepareLogsForDebug({}, false);

    const left = readdirSync(exportDir);
    expect(left).not.toContain('folder-link');
    expect(
      readFileSync(join(mockRoot, 'linked-folder', 'kept.txt'), 'utf-8'),
    ).toBe('kept');
    expect(left).toContain('support-logs');
    expect(left).not.toContain('stale.log');
    expect(left).not.toContain('dangling');
    expect(
      readFileSync(join(exportDir, 'support-logs', 'pearl_logs.zip'), 'utf-8'),
    ).toBe('zip');
  });

  it('drops partial first line after trim', () => {
    // The 1 MB tail starts inside the phrase, leaving only its last words.
    writeLog(
      'services/sc-1/deployment/agent/log.txt',
      `${fakes.seedPhrase}\n${'b'.repeat(ONE_MB - 20)}\nlast line\n`,
    );

    loadLogs().prepareLogsForDebug({}, true);

    const content = exported('sc-1_agent.log');
    expect(content).toMatch(/^\[File truncated - original size: /);
    expect(content).not.toContain('yellow');
    expect(content.endsWith('bbb\nlast line\n')).toBe(true);
  });

  /** `logs.js` as on macOS, with the ShipIt logs under the mock root. */
  const loadMacLogs = () => {
    let logs: typeof LogsFeature | undefined;
    jest.isolateModules(() => {
      const constants = jest.requireMock('../../../electron/constants');
      constants.isMac = true;
      constants.paths.shipItStderrLogFile = join(mockRoot, 'ShipIt_stderr.log');
      constants.paths.shipItStdoutLogFile = join(mockRoot, 'ShipIt_stdout.log');
      logs = jest.requireActual<typeof LogsFeature>(
        '../../../electron/features/logs',
      );
    });
    return logs as typeof LogsFeature;
  };

  it.each([false, true])(
    'exports both ShipIt logs on macOS, redacted (support: %s)',
    (forSupport) => {
      writeLog('ShipIt_stderr.log', `err ${fakes.launchToken}\n`);
      writeLog('ShipIt_stdout.log', `out ${fakes.launchToken}\n`);
      const logs = loadMacLogs();
      logs.holdLaunchTokenForExports(fakes.launchToken);

      logs.prepareLogsForDebug({}, forSupport);

      expect(exported('ShipIt_stderr.log')).toBe('err [REDACTED:token]\n');
      expect(exported('ShipIt_stdout.log')).toBe('out [REDACTED:token]\n');
    },
  );

  it('exports tm.log when agent_runner.log is absent', () => {
    writeLog('tm.log', 'tendermint line\n');

    loadLogs().prepareLogsForDebug({}, false);

    expect(exported('tm.log')).toBe('tendermint line\n');
  });

  it('reports an unreadable log in a support export and finishes it', () => {
    mkdirSync(join(mockRoot, 'services/sc-1/deployment/agent/log.txt'), {
      recursive: true,
    });

    loadLogs().prepareLogsForDebug({}, true);

    expect(exported('redaction_report.txt')).toBe(
      'sc-1_agent.log: unreadable\n',
    );
    expect(Object.keys(exportedFiles())).toContain('os_info.txt');
  });

  it('keeps only the header of a trimmed log with no whole line', () => {
    writeLog('services/sc-1/deployment/agent/log.txt', 'c'.repeat(ONE_MB + 10));

    loadLogs().prepareLogsForDebug({}, true);

    expect(exported('sc-1_agent.log')).toMatch(
      /^\[File truncated - original size: [\d.]+MB, showing last 1\.00MB\]\n$/,
    );
  });

  it('redacts every previous agent log and reports one it cannot read', () => {
    writeLog('services/sc-1/prev_log.txt', `jwt ${fakes.jwt}\n`);
    writeLog('services/sc-1/prev_log_2.txt', `restored ${fakes.seedPhrase}\n`);
    mkdirSync(join(mockRoot, 'services/sc-1/prev_log_3.txt'), {
      recursive: true,
    });

    loadLogs().prepareLogsForDebug({}, false);

    expect(exported('sc-1_prev_agent.log')).toBe('jwt [REDACTED:token]\n');
    expect(exported('sc-1_prev_agent_2.log')).toBe(
      'restored [REDACTED:seed_phrase]\n',
    );
    expect(exported('redaction_report.txt')).toBe(
      'sc-1_prev_agent_3.log: unreadable\n',
    );
  });

  it('zips no file a previous export left', () => {
    writeLog('tmp/stale.log', `left over ${fakes.jwt}`);

    loadLogs().prepareLogsForDebug({}, false);

    expect(Object.keys(exportedFiles())).not.toContain('stale.log');
  });
});
