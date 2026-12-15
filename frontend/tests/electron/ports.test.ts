import type * as Ports from '../../../electron/ports';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const {
  findPortHolderPids,
  findProcessName,
  freePort,
  killTree,
  middlewareBinaryNames,
  timedExecFile,
} = jest.requireActual<typeof Ports>('../../../electron/ports');

const logger = { electron: jest.fn() };

beforeEach(() => logger.electron.mockClear());

const BINARY_PATHS = {
  darwin: {
    arm64: 'bins/middleware/pearl_arm64',
    x64: 'bins/middleware/pearl_x64',
  },
  win32: { x64: 'bins/middleware/pearl_win.exe' },
  linux: {
    arm64: 'bins/middleware/pearl_arm64',
    x64: 'bins/middleware/pearl_x64',
  },
};

describe('middlewareBinaryNames', () => {
  it('lists the executable names of every bundled middleware', () => {
    expect(new Set(middlewareBinaryNames(BINARY_PATHS))).toEqual(
      new Set(['pearl_arm64', 'pearl_x64', 'pearl_win.exe']),
    );
  });
});

describe('freePort', () => {
  const setup = (
    availability: boolean[],
    pids: number[] = [4242],
    names: Record<number, string> = {
      4242: 'pearl_x64',
      4243: 'pearl_win.exe',
    },
  ) => {
    const isPortAvailable = jest.fn();
    availability.forEach((value) =>
      isPortAvailable.mockResolvedValueOnce(value),
    );
    isPortAvailable.mockResolvedValue(availability.at(-1));
    return {
      port: 8765,
      isPortAvailable,
      findPortHolderPids: jest.fn().mockResolvedValue(pids),
      findProcessName: jest.fn(async (pid: number) => names[pid]),
      middlewareNames: middlewareBinaryNames(BINARY_PATHS),
      killPid: jest.fn().mockResolvedValue(undefined),
      sleep: jest.fn().mockResolvedValue(undefined),
      logger,
      timeoutMs: 1000,
      intervalMs: 500,
    };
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

  it('kills a leftover middleware that still holds the port', async () => {
    const deps = setup([false, false, false, true], [4242, 4243]);
    await freePort(deps);
    expect(deps.findPortHolderPids).toHaveBeenCalledWith(8765);
    expect(deps.killPid.mock.calls).toEqual([[4242], [4243]]);
  });

  it.each(['node', 'python3', 'pearl'])(
    'never kills a %s process, and fails start-up',
    async (name) => {
      const deps = setup([false], [4242], { 4242: name });
      await expect(freePort(deps)).rejects.toThrow(
        'Port 8765 is still in use (process 4242)',
      );
      expect(deps.killPid).not.toHaveBeenCalled();
    },
  );

  it('kills only the middleware among several holders', async () => {
    const deps = setup([false, false, false, true], [1111, 4242], {
      1111: 'node',
      4242: 'pearl_arm64',
    });
    await freePort(deps);
    expect(deps.killPid.mock.calls).toEqual([[4242]]);
  });

  it('logs a holder that is not the middleware', async () => {
    const deps = setup([false], [4242], { 4242: 'node' });
    await expect(freePort(deps)).rejects.toThrow(
      'Port 8765 is still in use (process 4242)',
    );
    expect(deps.killPid).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining("not Pearl's middleware"),
    );
  });

  it('treats a failed name lookup as not the middleware, and logs it', async () => {
    const deps = setup([false]);
    deps.findProcessName.mockRejectedValue(new Error('ps failed'));
    await expect(freePort(deps)).rejects.toThrow('still in use');
    expect(deps.killPid).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      'Could not name process 4242 on port 8765: Error: ps failed',
    );
  });

  it('logs a failed listing or kill and fails start-up if the port stays held', async () => {
    const listing = setup([false]);
    listing.findPortHolderPids.mockRejectedValue(new Error('no lsof'));
    await expect(freePort(listing)).rejects.toThrow(
      'Port 8765 is still in use (process unknown)',
    );
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining(
        'Could not list processes on port 8765: Error: no lsof',
      ),
    );

    const killing = setup([false]);
    killing.killPid.mockRejectedValue(new Error('EPERM'));
    await expect(freePort(killing)).rejects.toThrow('still in use');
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

  it('finds nothing when lsof exits 1 (nothing listening)', async () => {
    const execFile = jest
      .fn()
      .mockRejectedValue(Object.assign(new Error('exit 1'), { code: 1 }));
    await expect(
      findPortHolderPids(8765, { platform: 'linux', execFile }),
    ).resolves.toEqual([]);
  });

  it('surfaces other lsof failures, such as lsof missing', async () => {
    const execFile = jest
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('spawn lsof ENOENT'), { code: 'ENOENT' }),
      );
    await expect(
      findPortHolderPids(8765, { platform: 'linux', execFile }),
    ).rejects.toThrow('ENOENT');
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
          '  TCP    127.0.0.1:8765         127.0.0.1:51000        CLOSE_WAIT      7777',
          '  TCP    127.0.0.1:51000        127.0.0.1:8765         ESTABLISHED     7777',
        ].join('\r\n'),
      );
    await expect(
      findPortHolderPids(8765, { platform: 'win32', execFile }),
    ).resolves.toEqual([4242]);
    expect(execFile).toHaveBeenCalledWith('netstat', ['-ano']);
  });

  it('finds IPv4 and IPv6 listeners whatever language netstat prints the state in', async () => {
    const execFile = jest
      .fn()
      .mockResolvedValue(
        [
          'Aktive Verbindungen',
          '  Proto  Lokale Adresse         Remoteadresse          Status           PID',
          '  TCP    127.0.0.1:8765         0.0.0.0:0              ABHÖREN          4242',
          '  TCP    [::1]:8765             [::]:0                 ABHÖREN          4343',
          '  TCP    127.0.0.1:8765         127.0.0.1:51000        WARTEND          7777',
          '  UDP    0.0.0.0:8765           *:*                                     5555',
        ].join('\r\n'),
      );
    await expect(
      findPortHolderPids(8765, { platform: 'win32', execFile }),
    ).resolves.toEqual([4242, 4343]);
  });
});

describe('findProcessName', () => {
  it('reads the executable name from ps on macOS and Linux', async () => {
    const execFile = jest
      .fn()
      .mockResolvedValue(
        '/Applications/Pearl.app/Contents/Resources/bins/middleware/pearl_arm64\n',
      );
    await expect(
      findProcessName(4242, { platform: 'darwin', execFile }),
    ).resolves.toBe('pearl_arm64');
    expect(execFile).toHaveBeenCalledWith('ps', ['-p', '4242', '-o', 'comm=']);
  });

  it('reads the image name from tasklist on Windows', async () => {
    const execFile = jest
      .fn()
      .mockResolvedValue(
        '"pearl_win.exe","4242","Console","1","120,000 K"\r\n',
      );
    await expect(
      findProcessName(4242, { platform: 'win32', execFile }),
    ).resolves.toBe('pearl_win.exe');
  });
});

describe('timedExecFile', () => {
  it('runs each lookup with the timeout and a SIGKILL, and returns its stdout', async () => {
    const execFileAsync = jest.fn().mockResolvedValue({ stdout: '4242\n' });
    const run = timedExecFile(execFileAsync, 10000);

    await expect(run('lsof', ['-t'])).resolves.toBe('4242\n');
    expect(execFileAsync).toHaveBeenCalledWith('lsof', ['-t'], {
      timeout: 10000,
      killSignal: 'SIGKILL',
    });
  });

  it('rejects when the lookup is killed for running too long', async () => {
    const killed = Object.assign(new Error('Command failed'), {
      killed: true,
      signal: 'SIGKILL',
    });
    const run = timedExecFile(jest.fn().mockRejectedValue(killed), 10000);
    await expect(run('netstat', ['-ano'])).rejects.toBe(killed);
  });
});

describe('killTree', () => {
  it('kills the children, then SIGKILLs the process', async () => {
    const calls: string[] = [];
    const killProcesses = jest.fn(async () => {
      calls.push('children');
    });
    const kill = jest.fn(() => {
      calls.push('kill');
    });

    await killTree(4242, { killProcesses, kill, logger });

    expect(killProcesses).toHaveBeenCalledWith(4242);
    expect(kill).toHaveBeenCalledWith(4242, 'SIGKILL');
    expect(calls).toEqual(['children', 'kill']);
  });

  it('still kills the process, and logs it, when killing the children fails', async () => {
    const kill = jest.fn();
    await killTree(4242, {
      killProcesses: jest.fn().mockRejectedValue(new Error('ps-tree failed')),
      kill,
      logger,
    });
    expect(kill).toHaveBeenCalledWith(4242, 'SIGKILL');
    expect(logger.electron).toHaveBeenCalledWith(
      'Failed to kill children of 4242: Error: ps-tree failed',
    );
  });
});
