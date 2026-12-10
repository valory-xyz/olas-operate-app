import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import type * as LogsFeature from '../../../electron/features/logs';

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

const exportedNames = () =>
  mockSanitizeLogs.mock.calls.map(([args]) => args.name as string);

describe('exportOcbLogs', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it('skips a service with no OCB log', () => {
    exportOcbLogs({
      agentDir: agentDirWithOcbFiles({}),
      serviceDirName: 'sc-1',
      forSupport: false,
    });

    expect(mockSanitizeLogs).not.toHaveBeenCalled();
  });

  it('exports ocb.log under the service name, whole outside support', () => {
    const agentDir = agentDirWithOcbFiles({ 'ocb.log': 'turn 1' });

    exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: false });

    expect(mockSanitizeLogs.mock.calls).toEqual([
      [
        {
          name: 'sc-1_ocb.log',
          filePath: join(agentDir, 'ocb', 'ocb.log'),
        },
      ],
    ]);
  });

  it('tails the OCB log to 1 MB for support', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': `${'a'.repeat(ONE_MB)}LAST`,
    });

    exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: true });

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

    exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: true });
    expect(exportedNames()).toEqual(['sc-1_ocb.log']);

    mockSanitizeLogs.mockReset();
    exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: false });
    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-1_ocb.1.log',
      filePath: previous,
    });
  });
});

describe('exportOcbLogs when an export fails', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it('names the file and service, and still exports the previous log', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-1_ocb.log') throw new Error('disk full');
    });

    exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: false });

    const [message] = mockLogger.mock.calls.at(-1) as [string];
    expect(message).toContain(join(agentDir, 'ocb', 'ocb.log'));
    expect(message).toContain('for sc-1: Error: disk full');
    expect(message).toMatch(/for sc-1: Error: disk full\n\s+at /);
    expect(exportedNames()).toContain('sc-1_ocb.1.log');
  });

  it('names the previous log when it fails, and does not throw', () => {
    const agentDir = agentDirWithOcbFiles({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    mockSanitizeLogs.mockImplementation(({ name }) => {
      if (name === 'sc-1_ocb.1.log') throw new Error('disk full');
    });

    expect(() =>
      exportOcbLogs({ agentDir, serviceDirName: 'sc-1', forSupport: false }),
    ).not.toThrow();

    const [message] = mockLogger.mock.calls.at(-1) as [string];
    expect(message).toContain(
      `${join(agentDir, 'ocb', 'ocb.log.1')} for sc-1: Error: disk full`,
    );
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
    });
    expect(existsSync(join(mockRoot, 'tmp', 'os_info.txt'))).toBe(true);
  });

  it('tails the OCB log for support and leaves the previous one out', () => {
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
    // a support export tails these unconditionally
    writeFileSync(join(mockRoot, 'next.log'), 'next');
    writeFileSync(join(mockRoot, 'electron.log'), 'electron');
    agentDirWithOcbFiles(
      { 'ocb.log': `${'a'.repeat(ONE_MB)}LAST`, 'ocb.log.1': 'before' },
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
    });
    expect(
      exportedNames().filter((name) => name.startsWith('sc-9_ocb')),
    ).toEqual([]);
  });
});
