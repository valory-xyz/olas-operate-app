import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs';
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
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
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

const serviceWith = (
  files: Record<string, string>,
  servicePath = mkdtempSync(join(tmpdir(), 'svc-')),
) => {
  mkdirSync(servicePath, { recursive: true });
  if (Object.keys(files).length > 0) {
    const ocbDir = join(servicePath, 'deployment', 'agent', 'ocb');
    mkdirSync(ocbDir, { recursive: true });
    Object.entries(files).forEach(([name, content]) =>
      writeFileSync(join(ocbDir, name), content),
    );
  }
  return servicePath;
};

describe('exportOcbLogs', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it('skips a service with no OCB log', () => {
    exportOcbLogs({
      servicePath: serviceWith({}),
      serviceDirName: 'sc-1',
      forSupport: false,
    });

    expect(mockSanitizeLogs).not.toHaveBeenCalled();
  });

  it('exports ocb.log under the service name, whole outside support', () => {
    const servicePath = serviceWith({ 'ocb.log': 'turn 1' });

    exportOcbLogs({ servicePath, serviceDirName: 'sc-1', forSupport: false });

    expect(mockSanitizeLogs.mock.calls).toEqual([
      [
        {
          name: 'sc-1_ocb.log',
          filePath: join(servicePath, 'deployment', 'agent', 'ocb', 'ocb.log'),
        },
      ],
    ]);
  });

  it('tails the OCB log to 1 MB for support', () => {
    const servicePath = serviceWith({
      'ocb.log': `${'a'.repeat(ONE_MB)}LAST`,
    });

    exportOcbLogs({ servicePath, serviceDirName: 'sc-1', forSupport: true });

    expect(mockSanitizeLogs).toHaveBeenCalledTimes(1);
    const { name, data } = mockSanitizeLogs.mock.calls[0][0];
    expect(name).toBe('sc-1_ocb.log');
    expect(data).toMatch(
      /^\[File truncated - original size: 1\.00MB, showing last 1\.00MB\]\n/,
    );
    expect(data.endsWith('LAST')).toBe(true);
  });

  it('exports the previous OCB log only when not for support', () => {
    const servicePath = serviceWith({
      'ocb.log': 'now',
      'ocb.log.1': 'before',
    });
    const previous = join(
      servicePath,
      'deployment',
      'agent',
      'ocb',
      'ocb.log.1',
    );

    exportOcbLogs({ servicePath, serviceDirName: 'sc-1', forSupport: true });
    expect(mockSanitizeLogs.mock.calls.map(([args]) => args.name)).toEqual([
      'sc-1_ocb.log',
    ]);

    mockSanitizeLogs.mockReset();
    exportOcbLogs({ servicePath, serviceDirName: 'sc-1', forSupport: false });
    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-1_ocb.1.log',
      filePath: previous,
    });
  });
});

describe('prepareLogsForDebug', () => {
  beforeEach(() => mockSanitizeLogs.mockReset());

  it("adds each service folder's OCB log beside its agent log", () => {
    mkdirSync(join(mockRoot, 'tmp'), { recursive: true });
    const servicePath = join(mockRoot, 'services', 'sc-7');
    serviceWith({ 'ocb.log': 'turn 1' }, servicePath);

    prepareLogsForDebug({}, false);

    expect(mockSanitizeLogs).toHaveBeenCalledWith({
      name: 'sc-7_ocb.log',
      filePath: join(servicePath, 'deployment', 'agent', 'ocb', 'ocb.log'),
    });
    expect(existsSync(join(mockRoot, 'tmp', 'os_info.txt'))).toBe(true);
  });
});
