import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import type * as LogsFeature from '../../../electron/features/logs';

// The Electron modules `logs.js` loads; neither is installed for the frontend.
jest.mock('electron', () => ({ ipcMain: { handle: jest.fn() } }), {
  virtual: true,
});
jest.mock('adm-zip', () => jest.fn(), { virtual: true });
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));
jest.mock('../../../electron/constants', () => ({
  isMac: false,
  paths: {},
}));
const mockSanitizeLogs = jest.fn();
jest.mock('../../../electron/utils/sanitizers', () => ({
  sanitizeLogs: (args: unknown) => mockSanitizeLogs(args),
}));

const { exportOcbLogs } = jest.requireActual<typeof LogsFeature>(
  '../../../electron/features/logs',
);

const ONE_MB = 1024 * 1024;

/** A service folder; `files` are written under its `deployment/agent/ocb/`. */
const serviceWith = (files: Record<string, string>) => {
  const servicePath = mkdtempSync(join(tmpdir(), 'svc-'));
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

  it('prepareLogsForDebug skips a missing OCB log', () => {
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

  it('prepareLogsForDebug tails the OCB log for support', () => {
    const servicePath = serviceWith({
      'ocb.log': `${'a'.repeat(ONE_MB)}LAST`,
    });

    exportOcbLogs({ servicePath, serviceDirName: 'sc-1', forSupport: true });

    expect(mockSanitizeLogs).toHaveBeenCalledTimes(1);
    const { name, data } = mockSanitizeLogs.mock.calls[0][0];
    expect(name).toBe('sc-1_ocb.log');
    expect(data).toMatch(/^\[File truncated - original size: 1\.00MB/);
    expect(data.endsWith('LAST')).toBe(true);
    expect(data.length).toBeLessThan(ONE_MB + 200);
  });

  it('prepareLogsForDebug exports the previous OCB log only when not for support', () => {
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
