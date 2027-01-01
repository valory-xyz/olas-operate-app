import net, { AddressInfo, Server } from 'net';

import type * as Ports from '../../../electron/ports';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const {
  findAvailablePort,
  findPortHolderPids,
  findProcessName,
  freePort,
  isPortAvailable,
  isPortUsable,
  killTree,
  middlewareBinaryNames,
  stopProcessTree,
  timedExecFile,
} = jest.requireActual<typeof Ports>('../../../electron/ports');

const logger = { electron: jest.fn() };

beforeEach(() => logger.electron.mockClear());

/** The key `stubProbes` reads for a probe of the wildcard address. */
const WILDCARD = '*';

/** Records each probe's host and binds a free port instead, unless `failures` names a code for it. */
const stubProbes = (
  failures:
    | Record<string, string>
    | ((port: number, host?: string) => string | undefined) = {},
) => {
  const hosts: Array<string | undefined> = [];
  const createServer = net.createServer;
  jest.spyOn(net, 'createServer').mockImplementation(() => {
    const server = createServer();
    const listen = server.listen.bind(server);
    server.listen = ((port: number, host: string, callback: () => void) => {
      hosts.push(host);
      const code =
        typeof failures === 'function'
          ? failures(port, host)
          : failures[host ?? WILDCARD];
      if (!code) return listen(0, '127.0.0.1', callback);
      process.nextTick(() =>
        server.emit('error', Object.assign(new Error(code), { code })),
      );
      return server;
    }) as never;
    return server;
  });
  return hosts;
};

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
      stopTree: jest.fn().mockResolvedValue(true),
      sleep: jest.fn().mockResolvedValue(undefined),
      logger,
      timeoutMs: 1000,
      intervalMs: 500,
    };
  };

  it('probes the port on the hosts it is given', async () => {
    const hosts = [undefined, '127.0.0.1', '::1'];
    const deps = { ...setup([false, true]), hosts };
    await freePort(deps);
    expect(deps.isPortAvailable.mock.calls).toEqual([
      [8765, hosts],
      [8765, hosts],
    ]);
  });

  const refused = () =>
    Object.assign(new Error('listen EACCES'), { code: 'EACCES' });

  it('fails at once with the bind error when the OS refuses the port and nothing holds it', async () => {
    const deps = setup([true], []);
    deps.isPortAvailable.mockReset().mockRejectedValue(refused());
    await expect(freePort(deps)).rejects.toThrow('EACCES');
    expect(deps.sleep).not.toHaveBeenCalled();
    expect(deps.stopTree).not.toHaveBeenCalled();
  });

  it('fails at once as in use when another program holds the refused port', async () => {
    const deps = setup([true], [4242], { 4242: 'node' });
    deps.isPortAvailable.mockReset().mockRejectedValue(refused());
    await expect(freePort(deps)).rejects.toHaveProperty('failure', {
      code: 'PORT_IN_USE',
    });
    expect(deps.sleep).not.toHaveBeenCalled();
    expect(deps.stopTree).not.toHaveBeenCalled();
  });

  it('stops a leftover middleware that holds the port exclusively, then carries on', async () => {
    const deps = setup([true]);
    deps.isPortAvailable
      .mockReset()
      .mockRejectedValueOnce(refused())
      .mockResolvedValue(true);
    await expect(freePort(deps)).resolves.toBeUndefined();
    expect(deps.sleep).not.toHaveBeenCalled();
    expect(deps.stopTree).toHaveBeenCalledWith(4242);
  });

  it('fails at once as in use, naming it, when the refused port is held by a middleware it cannot stop', async () => {
    const deps = setup([true]);
    deps.isPortAvailable.mockReset().mockRejectedValue(refused());
    deps.stopTree.mockResolvedValue(false);
    const failure = freePort(deps);
    await expect(failure).rejects.toThrow(
      'Port 8765 is still in use (process 4242)',
    );
    await expect(failure).rejects.toMatchObject({
      failure: { code: 'PORT_IN_USE' },
      cause: { code: 'EACCES' },
    });
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it('fails as in use when only one of two leftover middlewares can be stopped', async () => {
    const deps = setup([true], [4242, 4243]);
    deps.isPortAvailable.mockReset().mockRejectedValue(refused());
    deps.stopTree.mockImplementation(async (pid) => pid === 4242);
    await expect(freePort(deps)).rejects.toMatchObject({
      message: 'Port 8765 is still in use (process 4243)',
      failure: { code: 'PORT_IN_USE' },
      cause: { code: 'EACCES' },
    });
  });

  it.each([
    [true, '1111'],
    [false, '4242, 1111'],
  ])(
    'fails as in use when a leftover middleware and another program hold the refused port (middleware stopped: %s)',
    async (isStopped, holders) => {
      const deps = setup([true], [4242, 1111], {
        4242: 'pearl_x64',
        1111: 'node',
      });
      deps.isPortAvailable.mockReset().mockRejectedValue(refused());
      deps.stopTree.mockResolvedValue(isStopped);
      await expect(freePort(deps)).rejects.toMatchObject({
        message: `Port 8765 is still in use (process ${holders})`,
        failure: { code: 'PORT_IN_USE' },
        cause: { code: 'EACCES' },
      });
    },
  );

  it('carries on when stopping the leftover middleware frees the port, whatever else holds it', async () => {
    const deps = setup([true], [4242, 1111], {
      4242: 'pearl_x64',
      1111: 'node',
    });
    deps.isPortAvailable
      .mockReset()
      .mockRejectedValueOnce(refused())
      .mockResolvedValue(true);
    await expect(freePort(deps)).resolves.toBeUndefined();
    expect(deps.stopTree.mock.calls).toEqual([[4242]]);
  });

  it('fails as in use when a port another program holds is refused only later', async () => {
    const deps = setup([false], [4242, 1111], {
      4242: 'pearl_x64',
      1111: 'node',
    });
    deps.stopTree.mockImplementation(async () => {
      deps.isPortAvailable.mockRejectedValue(refused());
      return true;
    });
    await expect(freePort(deps)).rejects.toHaveProperty('failure', {
      code: 'PORT_IN_USE',
    });
  });

  it('fails with the bind error when the port stays refused after the middleware is stopped', async () => {
    const deps = setup([true]);
    deps.isPortAvailable.mockReset().mockRejectedValue(refused());
    await expect(freePort(deps)).rejects.toThrow('EACCES');
    expect(deps.stopTree).toHaveBeenCalledWith(4242);
  });

  it('fails with any other bind error at once', async () => {
    const deps = setup([true]);
    deps.isPortAvailable
      .mockReset()
      .mockRejectedValue(
        Object.assign(new Error('EINVAL'), { code: 'EINVAL' }),
      );
    await expect(freePort(deps)).rejects.toThrow('EINVAL');
    expect(deps.findPortHolderPids).not.toHaveBeenCalled();
  });

  it('kills nothing when the port is already free', async () => {
    const deps = setup([true]);
    await freePort(deps);
    expect(deps.findPortHolderPids).not.toHaveBeenCalled();
    expect(deps.stopTree).not.toHaveBeenCalled();
  });

  it('waits for a shutting-down middleware to release the port', async () => {
    const deps = setup([false, true]);
    await freePort(deps);
    expect(deps.sleep).toHaveBeenCalledWith(500);
    expect(deps.stopTree).not.toHaveBeenCalled();
  });

  it('waits for the port when its holder exits just before it is looked up', async () => {
    const deps = setup([false, false, false, false, true], []);
    await expect(freePort(deps)).resolves.toBeUndefined();
    expect(deps.stopTree).not.toHaveBeenCalled();
  });

  it('names a stopped middleware when the port stays in use', async () => {
    const deps = setup([false]);
    await expect(freePort(deps)).rejects.toMatchObject({
      message: 'Port 8765 is still in use (process 4242)',
      failure: { code: 'PORT_IN_USE' },
    });
    expect(deps.stopTree).toHaveBeenCalledWith(4242);
  });

  it('kills a leftover middleware that still holds the port', async () => {
    const deps = setup([false, false, false, true], [4242, 4243]);
    await freePort(deps);
    expect(deps.findPortHolderPids).toHaveBeenCalledWith(8765);
    expect(deps.stopTree.mock.calls).toEqual([[4242], [4243]]);
  });

  it.each(['node', 'python3', 'pearl'])(
    'never kills a %s process, and fails start-up',
    async (name) => {
      const deps = setup([false], [4242], { 4242: name });
      await expect(freePort(deps)).rejects.toMatchObject({
        message: 'Port 8765 is still in use (process 4242)',
        failure: { code: 'PORT_IN_USE' },
      });
      expect(deps.stopTree).not.toHaveBeenCalled();
    },
  );

  it('kills only the middleware among several holders', async () => {
    const deps = setup([false, false, false, true], [1111, 4242], {
      1111: 'node',
      4242: 'pearl_arm64',
    });
    await freePort(deps);
    expect(deps.stopTree.mock.calls).toEqual([[4242]]);
  });

  it('logs a holder that is not the middleware', async () => {
    const deps = setup([false], [4242], { 4242: 'node' });
    await expect(freePort(deps)).rejects.toThrow(
      'Port 8765 is still in use (process 4242)',
    );
    expect(deps.stopTree).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining("not Pearl's middleware"),
    );
  });

  it('treats a failed name lookup as not the middleware, and logs it', async () => {
    const deps = setup([false]);
    deps.findProcessName.mockRejectedValue(new Error('ps failed'));
    await expect(freePort(deps)).rejects.toThrow('still in use');
    expect(deps.stopTree).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      'Could not name process 4242 on port 8765: Error: ps failed',
    );
  });

  it('logs a failed listing, and fails start-up if the port stays held', async () => {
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
    killing.stopTree.mockResolvedValue(false);
    await expect(freePort(killing)).rejects.toThrow(
      'Port 8765 is still in use (process 4242)',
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

describe('stopProcessTree', () => {
  const deps = (kill: jest.Mock) => ({
    killProcesses: jest.fn().mockResolvedValue(undefined),
    kill,
    logger,
  });

  it('does nothing without a pid', async () => {
    const kill = jest.fn();
    await expect(stopProcessTree(undefined, deps(kill))).resolves.toBe(true);
    expect(kill).not.toHaveBeenCalled();
  });

  it('stops the tree', async () => {
    const kill = jest.fn();
    await expect(stopProcessTree(42, deps(kill))).resolves.toBe(true);
    expect(kill).toHaveBeenCalledWith(42, 'SIGKILL');
  });

  it('counts a process that is already gone as stopped', async () => {
    const kill = jest.fn(() => {
      throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
    });
    await expect(stopProcessTree(42, deps(kill))).resolves.toBe(true);
  });

  it('reports a failed stop without throwing', async () => {
    const kill = jest.fn(() => {
      throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    });
    await expect(stopProcessTree(42, deps(kill))).resolves.toBe(false);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Could not stop process 42'),
    );
  });
});

describe('port probes on given hosts', () => {
  const LOOPBACK = ['127.0.0.1', '::1'];
  let held: Server;
  let heldPort: number;

  beforeEach(async () => {
    held = net.createServer();
    await new Promise<void>((resolve) =>
      held.listen(0, '127.0.0.1', () => resolve()),
    );
    heldPort = (held.address() as AddressInfo).port;
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await new Promise((resolve) => held.close(resolve));
  });

  it('reports a port held on 127.0.0.1 as taken', async () => {
    await expect(isPortAvailable(heldPort, LOOPBACK)).resolves.toBe(false);
  });

  it('skips a port held on 127.0.0.1 when finding one', async () => {
    const found = await findAvailablePort({
      startPort: heldPort,
      endPort: heldPort + 50,
      hosts: LOOPBACK,
    });
    expect(found).not.toBe(heldPort);
    expect(found).toBeGreaterThan(heldPort);
  });

  it('binds each given host in turn, and the wildcard address by default', async () => {
    const hosts = stubProbes();
    await isPortAvailable(0, [undefined, ...LOOPBACK]);
    expect(hosts).toEqual([undefined, '127.0.0.1', '::1']);
    hosts.length = 0;
    await isPortAvailable(0);
    expect(hosts).toEqual([undefined]);
  });

  it('reports a port taken on ::1 as taken', async () => {
    stubProbes({ '::1': 'EADDRINUSE' });
    await expect(isPortAvailable(0, LOOPBACK)).resolves.toBe(false);
  });

  it.each(['EACCES', 'EPERM'])(
    'fails with %s when the OS refuses the port, which a search counts as unusable and logs',
    async (code) => {
      const hosts = stubProbes({ '127.0.0.1': code });
      await expect(isPortAvailable(0, LOOPBACK)).rejects.toThrow(code);
      await expect(isPortUsable(0, LOOPBACK, logger)).resolves.toBe(false);
      expect(logger.electron).toHaveBeenCalledWith(
        `Port 0 is refused (${code})`,
      );
      hosts.length = 0;
      await expect(
        findAvailablePort({ startPort: 1, endPort: 2, hosts: LOOPBACK }),
      ).rejects.toThrow('Unable to find an available port');
      expect(hosts).toEqual(['127.0.0.1', '127.0.0.1']);
    },
  );

  it('treats a refusal on the wildcard address the same way', async () => {
    stubProbes({ [WILDCARD]: 'EACCES' });
    await expect(isPortAvailable(0)).rejects.toThrow('EACCES');
    await expect(isPortUsable(0)).resolves.toBe(false);
  });

  it('counts a port in use as unusable without logging it', async () => {
    stubProbes({ '127.0.0.1': 'EADDRINUSE' });
    await expect(isPortUsable(0, LOOPBACK, logger)).resolves.toBe(false);
    expect(logger.electron).not.toHaveBeenCalled();
  });

  it('fails a search with any error that is not about the port', async () => {
    stubProbes({ '127.0.0.1': 'EINVAL' });
    await expect(isPortUsable(0, LOOPBACK)).rejects.toThrow('EINVAL');
  });

  it('fails with any other bind error', async () => {
    stubProbes({ '127.0.0.1': 'EINVAL' });
    await expect(isPortAvailable(0, LOOPBACK)).rejects.toThrow('EINVAL');
    await expect(
      findAvailablePort({ startPort: 1, endPort: 2, hosts: LOOPBACK }),
    ).rejects.toThrow('EINVAL');
  });

  it.each(['EADDRNOTAVAIL', 'EAFNOSUPPORT'])(
    'counts a host with no IPv6 loopback (%s) as free on ::1',
    async (code) => {
      stubProbes({ '::1': code });
      await expect(isPortAvailable(0, LOOPBACK)).resolves.toBe(true);
    },
  );

  it.each(['EADDRNOTAVAIL', 'EAFNOSUPPORT'])(
    'fails with %s on any host but ::1',
    async (code) => {
      stubProbes({ '127.0.0.1': code });
      await expect(isPortAvailable(0, LOOPBACK)).rejects.toThrow(code);
    },
  );
});

describe('findAvailablePort', () => {
  const PORT = 40123;
  beforeEach(() => stubProbes());
  afterEach(() => jest.restoreAllMocks());

  it('returns the last port of the range when it is the only one left', async () => {
    await expect(
      findAvailablePort({
        startPort: PORT,
        endPort: PORT,
        hosts: ['127.0.0.1'],
      }),
    ).resolves.toBe(PORT);
  });

  it('logs the refused ports it skipped once, whether it finds a port or not', async () => {
    jest.restoreAllMocks();
    stubProbes((port) => (port < PORT + 2 ? 'EACCES' : undefined));
    const range = { startPort: PORT, hosts: ['127.0.0.1'], logger };
    const summary = `Skipped 2 refused port(s) (EACCES) from ${PORT} to ${PORT + 1}`;

    await expect(
      findAvailablePort({ ...range, endPort: PORT + 2 }),
    ).resolves.toBe(PORT + 2);
    expect(logger.electron.mock.calls).toEqual([[summary]]);

    logger.electron.mockClear();
    await expect(
      findAvailablePort({ ...range, endPort: PORT + 1 }),
    ).rejects.toThrow('Unable to find an available port');
    expect(logger.electron.mock.calls).toEqual([[summary]]);
  });

  it('logs nothing when no port was refused', async () => {
    await findAvailablePort({ startPort: PORT, endPort: PORT, logger });
    expect(logger.electron).not.toHaveBeenCalled();
  });

  it('never returns an excluded port', async () => {
    await expect(
      findAvailablePort({
        startPort: PORT,
        endPort: PORT,
        excludePorts: [PORT],
        hosts: ['127.0.0.1'],
      }),
    ).rejects.toThrow('Unable to find an available port');
  });
});
