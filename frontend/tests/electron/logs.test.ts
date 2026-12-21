import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import type * as LogsFeature from '../../../electron/features/logs';
import fakes from './fixtures/redaction_fakes.json';

// The Electron modules `logs.js` loads; neither is installed for the frontend.
jest.mock('electron', () => ({ ipcMain: { handle: jest.fn() } }), {
  virtual: true,
});
jest.mock('adm-zip', () => jest.fn(() => ({ addLocalFile: jest.fn() })), {
  virtual: true,
});
const mockLogger = jest.fn();
jest.mock('../../../electron/logger', () => ({
  logger: { electron: (message: unknown) => mockLogger(message) },
}));
const mockRoot = mkdtempSync(join(tmpdir(), 'pearl-'));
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
const mockSanitizeLogs = jest.fn();
jest.mock('../../../electron/utils/sanitizers', () => ({
  ...jest.requireActual('../../../electron/utils/sanitizers'),
  sanitizeLogs: (args: unknown) => mockSanitizeLogs(args),
}));

const { exportOcbLogs, prepareLogsForDebug } = jest.requireActual<
  typeof LogsFeature
>('../../../electron/features/logs');

const ONE_MB = 1024 * 1024;

const madeDirs = [mockRoot];
afterAll(() =>
  madeDirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

const agentDirWithOcbFiles = (
  files: Record<string, string>,
  servicePath = mkdtempSync(join(tmpdir(), 'svc-')),
) => {
  madeDirs.push(servicePath);
  const agentDir = join(servicePath, 'deployment', 'agent');
  mkdirSync(agentDir, { recursive: true });
  if (Object.keys(files).length > 0) {
    const ocbDir = join(agentDir, 'ocb');
    mkdirSync(ocbDir, { recursive: true });
    Object.entries(files).forEach(([name, content]) =>
      writeFileSync(join(ocbDir, name), content),
    );
  }
  return agentDir;
};

const exportRun = (forSupport: boolean) => ({
  held: [],
  report: [] as string[],
  unremoved: [] as string[],
  forSupport,
});

const exportedNames = () =>
  mockSanitizeLogs.mock.calls.map(([args]) => args.name as string);

describe('exportOcbLogs', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it('skips a service with no OCB log', () => {
    exportOcbLogs(exportRun(false), {
      agentDir: agentDirWithOcbFiles({}),
      serviceDirName: 'sc-1',
    });

    expect(mockSanitizeLogs).not.toHaveBeenCalled();
  });

  it('exports ocb.log under the service name, whole outside support', () => {
    const agentDir = agentDirWithOcbFiles({ 'ocb.log': 'turn 1' });

    exportOcbLogs(exportRun(false), { agentDir, serviceDirName: 'sc-1' });

    expect(mockSanitizeLogs.mock.calls).toEqual([
      [
        {
          name: 'sc-1_ocb.log',
          filePath: join(agentDir, 'ocb', 'ocb.log'),
          held: [],
        },
      ],
    ]);
  });

  it('tails the OCB log to 1 MB for support', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': `${'a'.repeat(ONE_MB)}\nLAST`,
    });

    exportOcbLogs(exportRun(true), { agentDir, serviceDirName: 'sc-1' });

    expect(mockSanitizeLogs).toHaveBeenCalledTimes(1);
    const { name, data } = mockSanitizeLogs.mock.calls[0][0];
    expect(name).toBe('sc-1_ocb.log');
    expect(data).toMatch(
      /^\[File truncated - original size: 1\.00MB, showing last 1\.00MB\]\n/,
    );
    expect(data.endsWith('LAST')).toBe(true);
  });

  it('exports the previous OCB log only when not for support', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    const previous = join(agentDir, 'ocb', 'ocb.log.1');

    exportOcbLogs(exportRun(true), { agentDir, serviceDirName: 'sc-1' });
    expect(exportedNames()).toEqual(['sc-1_ocb.log']);

    mockSanitizeLogs.mockReset();
    exportOcbLogs(exportRun(false), { agentDir, serviceDirName: 'sc-1' });
    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-1_ocb.1.log',
      filePath: previous,
      held: [],
    });
  });
});

describe('exportOcbLogs when an export fails', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it('reports the failed log by name, and still exports the previous log', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-1_ocb.log') throw new Error('disk full');
    });
    const run = exportRun(false);

    exportOcbLogs(run, { agentDir, serviceDirName: 'sc-1' });

    expect(run.report).toEqual(['sc-1_ocb.log: redaction_failed']);
    const [message] = mockLogger.mock.calls.at(-1) as [string];
    expect(message).toMatch(
      /^Left sc-1_ocb\.log out of the log export: redaction_failed \(Error\)\n\s+at /,
    );
    expect(message).not.toContain('disk full');
    expect(exportedNames()).toContain('sc-1_ocb.1.log');
  });

  it('reports the previous log when it fails, and does not throw', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-1_ocb.1.log') throw new Error('disk full');
    });
    const run = exportRun(false);

    expect(() =>
      exportOcbLogs(run, { agentDir, serviceDirName: 'sc-1' }),
    ).not.toThrow();

    expect(run.report).toEqual(['sc-1_ocb.1.log: redaction_failed']);
  });
});

describe('prepareLogsForDebug', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it("adds each service folder's OCB log beside its agent log", () => {
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
    const servicePath = join(mockRoot, 'services', 'sc-7');
    agentDirWithOcbFiles({ 'ocb.log': 'turn 1' }, servicePath);

    prepareLogsForDebug({}, false);

    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-7_ocb.log',
      filePath: join(servicePath, 'deployment', 'agent', 'ocb', 'ocb.log'),
      held: [],
    });
    expect(exportedNames()).toContain('os_info.txt');
  });

  it('tails the OCB log for support and leaves the previous one out', () => {
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
    // a support export tails these unconditionally
    writeFileSync(join(mockRoot, 'next.log'), 'next');
    writeFileSync(join(mockRoot, 'electron.log'), 'electron');
    agentDirWithOcbFiles(
      { 'ocb.log': `${'a'.repeat(ONE_MB)}\nLAST`, 'ocb.log.1': 'before' },
      join(mockRoot, 'services', 'sc-8'),
    );

    prepareLogsForDebug({}, true);

    const ocb = mockSanitizeLogs.mock.calls
      .map(([args]) => args)
      .find((args) => args.name === 'sc-8_ocb.log');
    expect(ocb.data).toMatch(
      /^\[File truncated - original size: 1\.00MB, showing last 1\.00MB\]\n/,
    );
    expect(exportedNames()).not.toContain('sc-8_ocb.1.log');
  });

  it('skips a service with no OCB folder and exports the rest as before', () => {
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
    const agentDir = agentDirWithOcbFiles(
      {},
      join(mockRoot, 'services', 'sc-9'),
    );
    writeFileSync(join(agentDir, 'log.txt'), 'agent line');

    prepareLogsForDebug({}, false);

    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-9_agent.log',
      filePath: join(agentDir, 'log.txt'),
      held: [],
    });
    expect(
      exportedNames().filter((name) => name.startsWith('sc-9_ocb')),
    ).toEqual([]);
  });
});

describe('prepareLogsForDebug redaction report', () => {
  const { ExportFileError } = jest.requireActual<
    typeof import('../../../electron/utils/sanitizers')
  >('../../../electron/utils/sanitizers');

  const serviceWithAgentLog = (serviceDirName: string) => {
    const agentDir = agentDirWithOcbFiles(
      {},
      join(mockRoot, 'services', serviceDirName),
    );
    writeFileSync(join(agentDir, 'log.txt'), 'agent secret content');
  };

  const reportCall = () =>
    mockSanitizeLogs.mock.calls
      .map(([args]) => args)
      .find((args) => args.name === 'redaction_report.txt');

  beforeEach(() => {
    mockSanitizeLogs.mockReset();
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
  });

  it('reports unreadable file', () => {
    serviceWithAgentLog('sc-20');
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-20_agent.log') throw new ExportFileError('unreadable');
    });

    prepareLogsForDebug({}, false);

    expect(reportCall()?.data).toContain('sc-20_agent.log: unreadable\n');
  });

  it('reports redaction failure and continues', () => {
    serviceWithAgentLog('sc-22');
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-22_agent.log') {
        throw new ExportFileError('redaction_failed');
      }
    });

    expect(() => prepareLogsForDebug({}, false)).not.toThrow();

    expect(reportCall()?.data).toContain('sc-22_agent.log: redaction_failed\n');
    expect(exportedNames()).toContain('os_info.txt');
  });

  it('reports a file that cannot be written, even one with no outer guard', () => {
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'os_info.txt') {
        throw Object.assign(new Error('no space'), { code: 'ENOSPC' });
      }
    });

    expect(() => prepareLogsForDebug({}, false)).not.toThrow();

    expect(reportCall()?.data).toContain('os_info.txt: redaction_failed\n');
    const leftOut = mockLogger.mock.calls
      .map(([message]) => String(message))
      .find((message) => message.startsWith('Left os_info.txt out'));
    expect(leftOut).toContain('(ENOSPC)');
  });

  it('leaves out a file written only in part', () => {
    const tmp = join(mockRoot, 'tmp');
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'os_info.txt') {
        writeFileSync(join(tmp, name), 'half of it');
        throw Object.assign(new Error('no space'), { code: 'ENOSPC' });
      }
    });

    prepareLogsForDebug({}, false);

    expect(existsSync(join(tmp, 'os_info.txt'))).toBe(false);
    expect(reportCall()?.data).toContain('os_info.txt: redaction_failed\n');
  });

  it('leaves a partial file that cannot be removed out of the zip, and finishes', () => {
    serviceWithAgentLog('sc-23');
    const tmp = join(mockRoot, 'tmp');
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-23_agent.log') {
        writeFileSync(join(tmp, name), 'half of it');
        throw Object.assign(new Error('no space'), { code: 'ENOSPC' });
      }
      writeFileSync(join(tmp, name), 'redacted');
    });
    const fs = jest.requireActual('fs');
    const realRmSync = fs.rmSync;
    const rmSpy = jest
      .spyOn(fs, 'rmSync')
      .mockImplementation((target, options) => {
        if (String(target).endsWith('sc-23_agent.log')) {
          throw Object.assign(new Error('busy'), { code: 'EBUSY' });
        }
        return realRmSync(target, options);
      });
    const AdmZip = jest.requireMock('adm-zip') as jest.Mock;
    AdmZip.mockClear();
    try {
      expect(() => prepareLogsForDebug({}, false)).not.toThrow();
    } finally {
      rmSpy.mockRestore();
    }
    const zipped = AdmZip.mock.results
      .at(-1)
      ?.value.addLocalFile.mock.calls.map(([file]: [string]) => file);
    expect(zipped).not.toContain(join(tmp, 'sc-23_agent.log'));
    expect(zipped).toEqual(
      expect.arrayContaining([
        join(tmp, 'os_info.txt'),
        join(tmp, 'redaction_report.txt'),
      ]),
    );
    expect(reportCall()?.data).toContain('sc-23_agent.log: redaction_failed\n');
  });

  it('logs a failed export by the cause code, never its message', async () => {
    const secret = fakes.launchToken;
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'os_info.txt') throw new ExportFileError('unreadable');
      if (name === 'redaction_report.txt') {
        throw new ExportFileError(
          'redaction_failed',
          Object.assign(new Error(`denied: ${secret}`), { code: 'EACCES' }),
        );
      }
    });
    const handle = jest.requireMock('electron').ipcMain.handle as jest.Mock;
    const [, saveForSupport] = handle.mock.calls
      .filter(([channel]) => channel === 'save-logs-for-support')
      .at(-1);
    mockLogger.mockClear();

    await expect(saveForSupport({}, {})).resolves.toEqual({ success: false });

    const logged = mockLogger.mock.calls.map(([message]) => String(message));
    expect(
      logged.some((message) =>
        message.startsWith('Log export failed (EACCES)'),
      ),
    ).toBe(true);
    expect(logged.join('\n')).not.toContain(secret);
  });

  it('fails the export when the report itself cannot be written', () => {
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'os_info.txt') throw new ExportFileError('unreadable');
      if (name === 'redaction_report.txt') throw new Error('no space');
    });

    expect(() => prepareLogsForDebug({}, false)).toThrow('no space');
  });

  it('report holds no file content', () => {
    serviceWithAgentLog('sc-21');
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-21_agent.log') {
        throw new ExportFileError('unreadable');
      }
    });

    prepareLogsForDebug({}, false);

    const lines = (reportCall()?.data as string).trim().split('\n');
    lines.forEach((line) =>
      expect(line).toMatch(/^[\w.-]+: (unreadable|redaction_failed)$/),
    );
    expect(reportCall()?.data).not.toContain('agent secret content');
  });

  it('no report when nothing failed', () => {
    prepareLogsForDebug({}, false);
    expect(reportCall()).toBeUndefined();
  });

  it('passes os_info.txt through the redactor', () => {
    const { sanitizeLogs } = jest.requireActual<
      typeof import('../../../electron/utils/sanitizers')
    >('../../../electron/utils/sanitizers');
    mockSanitizeLogs.mockImplementation(sanitizeLogs);
    let logs: typeof LogsFeature | undefined;
    jest.isolateModules(() => {
      logs = jest.requireActual<typeof LogsFeature>(
        '../../../electron/features/logs',
      );
    });
    // A held word os_info.txt always carries shows the redactor ran on it.
    logs?.holdLaunchTokenForExports('OS Platform');

    logs?.prepareLogsForDebug({}, true);

    const osInfo = readFileSync(join(mockRoot, 'tmp', 'os_info.txt'), 'utf-8');
    expect(osInfo).toContain('[REDACTED:token]:');
    expect(osInfo).not.toContain('OS Platform');
  });
});
