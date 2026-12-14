import type * as StopBackend from '../../../electron/utils/stopBackend';

const { findPortHolderPids, stopBackend, freePort } = jest.requireActual<
  typeof StopBackend
>('../../../electron/utils/stopBackend');

const BACKEND = 'https://localhost:8765';
const logger = { electron: jest.fn() };

beforeEach(() => logger.electron.mockClear());

describe('stopBackend', () => {
  const run = (fetch: jest.Mock) =>
    stopBackend({
      backendUrl: BACKEND,
      token: 'launch-token',
      fetch,
      readKillSecret: () => 'killsecret',
      logger,
      stringify: JSON.stringify,
    });

  it('sends /shutdown with the token, then the kill route', async () => {
    const fetch = jest.fn().mockResolvedValue({ json: async () => ({}) });

    await run(fetch);

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${BACKEND}/shutdown`,
      `${BACKEND}/api`,
      `${BACKEND}/killsecret`,
    ]);
    expect(fetch.mock.calls[0][1]).toEqual({
      headers: { Authorization: 'Bearer launch-token' },
    });
    expect(fetch.mock.calls[2][1]).toBeUndefined();
  });

  it('still tries the kill route when /shutdown fails', async () => {
    const fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('refused'))
      .mockResolvedValue({ json: async () => ({}) });

    await run(fetch);

    expect(fetch).toHaveBeenLastCalledWith(`${BACKEND}/killsecret`);
  });

  it('never logs the token', async () => {
    const fetch = jest.fn().mockRejectedValue(new Error('refused'));
    await run(fetch);
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain(
      'launch-token',
    );
  });
});

describe('freePort', () => {
  const setup = (availability: boolean[], pids: number[] = [4242]) => {
    const isPortAvailable = jest.fn();
    availability.forEach((value) =>
      isPortAvailable.mockResolvedValueOnce(value),
    );
    isPortAvailable.mockResolvedValue(availability.at(-1));
    const deps = {
      port: 8765,
      isPortAvailable,
      findPortHolderPids: jest.fn().mockResolvedValue(pids),
      killPid: jest.fn(),
      sleep: jest.fn().mockResolvedValue(undefined),
      logger,
      timeoutMs: 1000,
      intervalMs: 500,
    };
    return deps;
  };

  it('kills nothing when the port is already free', async () => {
    const deps = setup([true]);
    await freePort(deps);
    expect(deps.findPortHolderPids).not.toHaveBeenCalled();
    expect(deps.killPid).not.toHaveBeenCalled();
  });

  it('waits for a shutting-down middleware to release the port', async () => {
    const deps = setup([false, true]);
    await freePort(deps);
    expect(deps.sleep).toHaveBeenCalledWith(500);
    expect(deps.killPid).not.toHaveBeenCalled();
  });

  it('kills whatever still holds the port after the wait', async () => {
    const deps = setup([false], [4242, 4243]);
    await freePort(deps);
    expect(deps.findPortHolderPids).toHaveBeenCalledWith(8765);
    expect(deps.killPid.mock.calls).toEqual([[4242], [4243]]);
  });

  it('logs and carries on when listing or killing fails', async () => {
    const deps = setup([false]);
    deps.findPortHolderPids.mockRejectedValue(new Error('no lsof'));
    await expect(freePort(deps)).resolves.toBeUndefined();
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Could not list processes on port 8765'),
    );

    const killing = setup([false]);
    killing.killPid.mockImplementation(() => {
      throw new Error('EPERM');
    });
    await expect(freePort(killing)).resolves.toBeUndefined();
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Failed to kill process 4242'),
    );
  });
});

describe('findPortHolderPids', () => {
  it('reads listening PIDs from lsof on macOS and Linux', async () => {
    const execFile = jest.fn().mockResolvedValue('4242\n4242\n4243\n');
    await expect(
      findPortHolderPids(8765, { platform: 'darwin', execFile }),
    ).resolves.toEqual([4242, 4243]);
    expect(execFile).toHaveBeenCalledWith('lsof', [
      '-nP',
      '-iTCP:8765',
      '-sTCP:LISTEN',
      '-t',
    ]);
  });

  it('finds nothing when lsof exits non-zero', async () => {
    const execFile = jest.fn().mockRejectedValue(new Error('exit 1'));
    await expect(
      findPortHolderPids(8765, { platform: 'linux', execFile }),
    ).resolves.toEqual([]);
  });

  it('reads listening PIDs on the port from netstat on Windows', async () => {
    const execFile = jest
      .fn()
      .mockResolvedValue(
        [
          'Active Connections',
          '  Proto  Local Address          Foreign Address        State           PID',
          '  TCP    127.0.0.1:8765         0.0.0.0:0              LISTENING       4242',
          '  TCP    127.0.0.1:18765        0.0.0.0:0              LISTENING       9999',
          '  TCP    127.0.0.1:51000        127.0.0.1:8765         ESTABLISHED     7777',
        ].join('\r\n'),
      );
    await expect(
      findPortHolderPids(8765, { platform: 'win32', execFile }),
    ).resolves.toEqual([4242]);
  });
});
