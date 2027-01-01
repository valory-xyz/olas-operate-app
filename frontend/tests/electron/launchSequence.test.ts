import { createServer, Server } from 'http';
import { AddressInfo } from 'net';

import type * as LaunchConfig from '../../../electron/utils/launchConfig';
import type * as LaunchSequence from '../../../electron/utils/launchSequence';
import { makeFakeDaemon } from '../helpers/fakeDaemon';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const {
  createLaunchedDaemon,
  daemonCommand,
  launchServices,
  listen,
  listenOnLoopback,
  pearlOriginFor,
  spawnDaemon,
  waitForDevServer,
} = jest.requireActual<typeof LaunchSequence>(
  '../../../electron/utils/launchSequence',
);

const { createLaunchTokenUses } = jest.requireActual<typeof LaunchConfig>(
  '../../../electron/utils/launchConfig',
);

const TOKEN = 'launch-token-value';
const PORT_RANGE = { startPort: 39152, endPort: 65535 };

const startDaemon = () => {
  const daemon = makeFakeDaemon();
  const spawn = jest.fn(() => daemon);
  const logger = { electron: jest.fn(), cli: jest.fn() };
  const daemonLaunch = {
    config: { token: TOKEN, allowed_origin: 'http://localhost:3000' },
    markServing: jest.fn(),
  };
  const launchedDaemon = { track: jest.fn() };
  const started = spawnDaemon({
    spawn: spawn as never,
    command: 'pearl_x64',
    args: ['daemon', '--port=8765'],
    options: { env: { PATH: '/usr/bin' } },
    daemonLaunch,
    launchedDaemon,
    logger,
  });
  return {
    ...started,
    fake: daemon,
    spawn,
    logger,
    daemonLaunch,
    launchedDaemon,
  };
};

const SSL = { keyPath: '/ssl/key.pem', certPath: '/ssl/cert.pem' };

describe('daemonCommand', () => {
  it('production runs the bundled binary with only the port, home and certificate, in the given env', () => {
    const env = { PATH: '/usr/bin' };
    expect(
      daemonCommand({
        runner: {
          kind: 'bundled',
          binPath: '/app/bins/middleware/pearl_x64',
          env,
        },
        port: 8765,
        home: '/home/user/.operate',
        ...SSL,
      }),
    ).toEqual({
      command: '/app/bins/middleware/pearl_x64',
      args: [
        'daemon',
        '--port=8765',
        '--home=/home/user/.operate',
        '--ssl-keyfile=/ssl/key.pem',
        '--ssl-certfile=/ssl/cert.pem',
      ],
      options: { env },
    });
  });

  it('dev runs the daemon through uv with the same arguments, in the given env', () => {
    const env = { PATH: '/usr/bin' };
    expect(
      daemonCommand({
        runner: { kind: 'dev', env },
        port: 8000,
        home: '.operate',
        ...SSL,
      }),
    ).toEqual({
      command: 'uv',
      args: [
        'run',
        'operate',
        'daemon',
        '--port=8000',
        '--home=.operate',
        '--ssl-keyfile=/ssl/key.pem',
        '--ssl-certfile=/ssl/cert.pem',
      ],
      options: { env },
    });
  });

  it('refuses a bundled runner with no binary path', () => {
    expect(() =>
      daemonCommand({
        runner: { kind: 'bundled', binPath: '', env: {} },
        port: 8765,
        home: '/home/user/.operate',
        ...SSL,
      }),
    ).toThrow('No bundled middleware binary to run');
  });
});

describe('spawnDaemon', () => {
  it('writes LaunchConfig to stdin and ends it', () => {
    const { fake } = startDaemon();
    const line = fake.stdin.write.mock.calls[0][0] as string;
    expect(JSON.parse(line)).toEqual({
      token: TOKEN,
      allowed_origin: 'http://localhost:3000',
    });
    expect(fake.stdin.end).toHaveBeenCalled();
  });

  it('spawns exactly the command it is given, with no token in it', () => {
    const { spawn } = startDaemon();
    expect(spawn).toHaveBeenCalledWith('pearl_x64', ['daemon', '--port=8765'], {
      env: { PATH: '/usr/bin' },
    });
    expect(JSON.stringify(spawn.mock.calls)).not.toContain(TOKEN);
  });

  it("tracks the spawned daemon as this launch's", () => {
    const { fake, launchedDaemon } = startDaemon();
    expect(launchedDaemon.track).toHaveBeenCalledWith(fake);
  });

  it('returns the spawned daemon', () => {
    const { daemon, fake } = startDaemon();
    expect(daemon).toBe(fake);
  });

  describe('markServing', () => {
    it('is called once the daemon serves, before ready resolves', async () => {
      const { fake, daemonLaunch, ready } = startDaemon();
      expect(daemonLaunch.markServing).not.toHaveBeenCalled();
      fake.stderr.emit(
        'data',
        Buffer.from('INFO: Uvicorn running on https://'),
      );
      await ready;
      expect(daemonLaunch.markServing).toHaveBeenCalledTimes(1);
    });

    it('is not called when the daemon cannot bind its port', async () => {
      const { fake, daemonLaunch, ready } = startDaemon();
      fake.stderr.emit(
        'data',
        Buffer.from('ERROR: error while attempting to bind on address'),
      );
      await expect(ready).rejects.toThrow('port already in use');
      expect(daemonLaunch.markServing).not.toHaveBeenCalled();
    });

    it('is not called when the daemon exits first', async () => {
      const { fake, daemonLaunch, ready } = startDaemon();
      fake.emit('exit', 1, null);
      fake.emit('close', 1, null);
      await expect(ready).rejects.toThrow('Middleware exited with code 1');
      expect(daemonLaunch.markServing).not.toHaveBeenCalled();
    });
  });

  it('is ready once the daemon serves', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn running on https://'));
    await expect(ready).resolves.toBeUndefined();
  });

  it('is ready when the line that says so arrives in pieces', async () => {
    const { ready, fake, daemonLaunch } = startDaemon();
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn run'));
    expect(daemonLaunch.markServing).not.toHaveBeenCalled();
    fake.stderr.emit('data', Buffer.from('ning on https://'));
    await expect(ready).resolves.toBeUndefined();
  });

  it('fails the launch without `close` when a child keeps the output open', async () => {
    jest.useFakeTimers();
    const { ready, fake } = startDaemon();
    fake.emit('exit', 1, null);
    jest.advanceTimersByTime(1000);
    jest.useRealTimers();
    await expect(ready).rejects.toThrow('Middleware exited with code 1');
  });

  it('fails the launch when the daemon cannot bind its port', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit(
      'data',
      Buffer.from(
        'ERROR: [Errno 98] error while attempting to bind on address',
      ),
    );
    await expect(ready).rejects.toMatchObject({
      message: 'Middleware port already in use',
      failure: { code: 'PORT_IN_USE' },
    });
  });

  it('fails the launch when the daemon closes stdin before reading its config', async () => {
    const { ready, fake } = startDaemon();
    fake.stdin.emit(
      'error',
      Object.assign(new Error('EPIPE'), { code: 'EPIPE' }),
    );
    await expect(ready).rejects.toThrow(
      'Could not send the launch config (EPIPE)',
    );
  });

  it('fails the launch when the daemon cannot be spawned', async () => {
    const { ready, fake, logger } = startDaemon();
    fake.emit(
      'error',
      Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }),
    );
    await expect(ready).rejects.toThrow('spawn ENOENT');
    expect(logger.electron).toHaveBeenCalledWith(
      'Could not start the middleware (ENOENT)',
    );
  });

  it.each([1, 0])(
    'daemon exit surfaces start-up error (code %s)',
    async (code) => {
      const { ready, fake, logger } = startDaemon();
      fake.emit('exit', code, null);
      fake.emit('close', code, null);
      await expect(ready).rejects.toThrow(
        `Middleware exited with code ${code}`,
      );
      expect(logger.electron).toHaveBeenCalledWith(
        `Middleware exited (code ${code}, signal null)`,
      );
    },
  );

  describe('a failure the daemon reports', () => {
    const REPORT =
      'PEARL_START_FAILURE {"code": "FILE_UNREADABLE", "file": "user.json"}';
    const FAILURE = { code: 'FILE_UNREADABLE', file: 'user.json' };

    it('is read from among other output', async () => {
      const { ready, fake, daemonLaunch } = startDaemon();
      fake.stderr.emit('data', Buffer.from(`Checking files\n${REPORT}\r\n`));
      fake.emit('exit', 1, null);
      await expect(ready).rejects.toHaveProperty('failure', FAILURE);
      expect(daemonLaunch.markServing).not.toHaveBeenCalled();
    });

    it('is read as one when it arrives in pieces', async () => {
      const { ready, fake } = startDaemon();
      fake.stderr.emit('data', Buffer.from(`started\n${REPORT.slice(0, 30)}`));
      fake.stderr.emit('data', Buffer.from(`${REPORT.slice(30)}\n`));
      await expect(ready).rejects.toHaveProperty('failure', FAILURE);
    });

    it('is read when it arrives after the exit, with no line break', async () => {
      jest.useFakeTimers();
      const { ready, fake } = startDaemon();
      fake.emit('exit', 1, null);
      fake.stderr.emit('data', Buffer.from(REPORT));
      fake.emit('close', 1, null);
      jest.useRealTimers();
      await expect(ready).rejects.toHaveProperty('failure', FAILURE);
    });

    it('wins over stdin closing early', async () => {
      const { ready, fake } = startDaemon();
      fake.stdin.emit(
        'error',
        Object.assign(new Error('EPIPE'), { code: 'EPIPE' }),
      );
      fake.stderr.emit('data', Buffer.from(`${REPORT}\n`));
      await expect(ready).rejects.toHaveProperty('failure', FAILURE);
    });
  });

  it('token absent from logs', () => {
    const { fake, logger } = startDaemon();
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn running on https://'));
    fake.stdout.emit('data', Buffer.from('started'));
    fake.stdin.emit(
      'error',
      Object.assign(new Error('EPIPE'), { code: 'EPIPE' }),
    );
    fake.emit('exit', 0, null);

    expect(JSON.stringify(logger.cli.mock.calls)).not.toContain(TOKEN);
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain(TOKEN);
  });
});

describe('launchServices', () => {
  const run = ({
    busyPorts = [] as number[],
    isMiddlewarePortMovable = false,
  } = {}) => {
    const calls: string[] = [];
    const freePorts = [39200, 39201];
    const record =
      (name: string, result?: unknown) =>
      async (...args: unknown[]) => {
        calls.push(name);
        return typeof result === 'function' ? result(...args) : result;
      };
    const steps = {
      ports: { operate: 8765, next: 3000 },
      isMiddlewarePortMovable,
      isPortUsable: jest.fn(
        record('isPortUsable', (port: number) => !busyPorts.includes(port)),
      ),
      findAvailablePort: jest.fn(
        record('findAvailablePort', () => freePorts.shift()),
      ),
      portRange: PORT_RANGE,
      stopBackend: jest.fn(record('stopBackend')),
      freeMiddlewarePort: jest.fn(record('freeMiddlewarePort')),
      startDaemon: jest.fn(record('startDaemon')),
      startFrontend: jest.fn(record('startFrontend')),
      stopDaemon: jest.fn(record('stopDaemon')),
    };
    return { steps, calls, launch: () => launchServices(steps) };
  };

  it('production stops and frees the middleware before probing ports, then starts the daemon and the frontend', async () => {
    const { calls, launch } = run();
    await launch();
    expect(calls).toEqual([
      'stopBackend',
      'freeMiddlewarePort',
      'isPortUsable',
      'startDaemon',
      'startFrontend',
    ]);
  });

  it('dev stops a leftover middleware but never kills a port holder', async () => {
    const { steps, calls, launch } = run({ isMiddlewarePortMovable: true });
    await launch();
    expect(steps.freeMiddlewarePort).not.toHaveBeenCalled();
    expect(calls.indexOf('stopBackend')).toBeLessThan(
      calls.indexOf('isPortUsable'),
    );
  });

  it('hands the daemon the fallback Next port as its allowed origin', async () => {
    const { steps, calls, launch } = run({ busyPorts: [3000] });
    await expect(launch()).resolves.toEqual({ operate: 8765, next: 39200 });

    expect(calls.indexOf('findAvailablePort')).toBeLessThan(
      calls.indexOf('startDaemon'),
    );
    expect(steps.startDaemon).toHaveBeenCalledWith(
      { operate: 8765, next: 39200 },
      'http://localhost:39200',
    );
    expect(steps.findAvailablePort).toHaveBeenCalledWith({
      ...PORT_RANGE,
      excludePorts: [8765],
      hosts: [undefined, '127.0.0.1', '::1'],
    });
  });

  it('starts the frontend on the same Next port the daemon trusts', async () => {
    const { steps, launch } = run({ busyPorts: [3000] });
    await launch();
    const [daemonPorts, allowedOrigin] = steps.startDaemon.mock.calls[0];
    const [frontendPorts] = steps.startFrontend.mock.calls[0] as [
      { operate: number; next: number },
    ];
    expect(frontendPorts).toEqual(daemonPorts);
    expect(frontendPorts.next).toBe(39200);
    expect(allowedOrigin).toBe('http://localhost:39200');
  });

  it('keeps a fixed middleware port even when it is busy', async () => {
    const { steps, launch } = run({ busyPorts: [8765] });
    await launch();
    expect(steps.startDaemon).toHaveBeenCalledWith(
      { operate: 8765, next: 3000 },
      'http://localhost:3000',
    );
    expect(steps.findAvailablePort).not.toHaveBeenCalled();
  });

  it('keeps a movable middleware port that is free', async () => {
    const { steps, launch } = run({ isMiddlewarePortMovable: true });
    await launch();
    expect(steps.startDaemon).toHaveBeenCalledWith(
      { operate: 8765, next: 3000 },
      'http://localhost:3000',
    );
    expect(steps.findAvailablePort).not.toHaveBeenCalled();
  });

  it('moves a busy movable middleware port, and keeps Next off it', async () => {
    const { steps, launch } = run({
      busyPorts: [8765, 3000],
      isMiddlewarePortMovable: true,
    });
    await launch();
    expect(steps.startDaemon).toHaveBeenCalledWith(
      { operate: 39200, next: 39201 },
      'http://localhost:39201',
    );
    expect(steps.findAvailablePort).toHaveBeenLastCalledWith({
      ...PORT_RANGE,
      excludePorts: [39200],
      hosts: [undefined, '127.0.0.1', '::1'],
    });
  });

  it('does not start the frontend when the daemon fails to start, and stops the daemon', async () => {
    const { steps, launch } = run();
    steps.startDaemon.mockRejectedValueOnce(new Error('Middleware exited'));
    await expect(launch()).rejects.toThrow('Middleware exited');
    expect(steps.startFrontend).not.toHaveBeenCalled();
    expect(steps.stopDaemon).toHaveBeenCalledTimes(1);
  });

  it('stops the daemon when the frontend fails to start', async () => {
    const { steps, calls, launch } = run();
    steps.startFrontend.mockRejectedValueOnce(new Error('EADDRINUSE'));
    await expect(launch()).rejects.toThrow('EADDRINUSE');
    expect(calls.slice(-2)).toEqual(['startDaemon', 'stopDaemon']);
    expect(steps.stopDaemon).toHaveBeenCalledTimes(1);
  });

  it("probes Next's port on the addresses production and dev bind", async () => {
    const { steps, launch } = run({ busyPorts: [3000] });
    await launch();
    const hosts = [undefined, '127.0.0.1', '::1'];
    expect(steps.isPortUsable).toHaveBeenCalledWith(3000, hosts);
    expect(steps.findAvailablePort).toHaveBeenCalledWith(
      expect.objectContaining({ hosts, excludePorts: [8765] }),
    );
  });

  it('probes a movable middleware port on the wildcard address and both loopbacks', async () => {
    const { steps, launch } = run({
      busyPorts: [8765],
      isMiddlewarePortMovable: true,
    });
    await launch();
    const hosts = [undefined, '127.0.0.1', '::1'];
    expect(steps.isPortUsable).toHaveBeenCalledWith(8765, hosts);
    expect(steps.findAvailablePort).toHaveBeenCalledWith(
      expect.objectContaining({ hosts, excludePorts: [] }),
    );
  });

  it.each([
    'isPortUsable',
    'findAvailablePort',
    'stopBackend',
    'freeMiddlewarePort',
    'startDaemon',
    'startFrontend',
    'stopDaemon',
  ] as const)(
    'refuses to start, naming it, when %s is missing',
    async (missing) => {
      const { steps, calls } = run();
      const { [missing]: _dropped, ...rest } = steps;
      await expect(launchServices(rest as never)).rejects.toThrow(
        `launchServices is missing ${missing}`,
      );
      expect(calls).toEqual([]);
    },
  );

  it('leaves the daemon running when the launch succeeds', async () => {
    const { steps, launch } = run();
    await launch();
    expect(steps.stopDaemon).not.toHaveBeenCalled();
  });
});

describe('listen', () => {
  const servers: Server[] = [];
  afterEach(async () => {
    await Promise.all(
      servers
        .splice(0)
        .map((server) => new Promise((resolve) => server.close(resolve))),
    );
  });
  const serve = () => {
    const server = createServer();
    servers.push(server);
    return server;
  };

  it('resolves once the server listens on the given host and port', async () => {
    const server = serve();
    await listen(server, 0, '127.0.0.1');
    expect(server.listening).toBe(true);
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
  });

  it('rejects when the port is taken', async () => {
    const first = serve();
    await listen(first, 0, '127.0.0.1');
    const { port } = first.address() as AddressInfo;
    await expect(listen(serve(), port, '127.0.0.1')).rejects.toThrow(
      'EADDRINUSE',
    );
  });
});

describe('listenOnLoopback', () => {
  type Fake = {
    host?: string;
    once: jest.Mock;
    off: jest.Mock;
    close: jest.Mock;
    listen: jest.Mock;
  };
  const fakeServers = (failures: Record<string, string> = {}) => {
    const created: Fake[] = [];
    const createServer = () => {
      const handlers: Record<string, (error?: unknown) => void> = {};
      const server: Fake = {
        once: jest.fn((name, fn) => {
          handlers[name] = fn;
        }),
        off: jest.fn(),
        close: jest.fn(),
        listen: jest.fn((_port: number, host: string) => {
          server.host = host;
          const code = failures[host];
          if (code) handlers.error(Object.assign(new Error(code), { code }));
          else handlers.listening();
        }),
      };
      created.push(server);
      return server;
    };
    return { created, createServer: createServer as never };
  };
  const logger = { electron: jest.fn() };

  it('serves on both loopback addresses', async () => {
    const { created, createServer } = fakeServers();
    const servers = await listenOnLoopback(createServer, 3000, logger);
    expect(servers).toHaveLength(2);
    expect(created.map((server) => server.host)).toEqual(['127.0.0.1', '::1']);
  });

  it.each(['EADDRNOTAVAIL', 'EAFNOSUPPORT'])(
    'serves on IPv4 alone when the host has no IPv6 loopback (%s)',
    async (code) => {
      const { created, createServer } = fakeServers({ '::1': code });
      const servers = await listenOnLoopback(createServer, 3000, logger);
      expect(servers).toEqual([created[0]]);
      expect(created[0].close).not.toHaveBeenCalled();
    },
  );

  it('fails, closing the IPv4 server, when the IPv6 loopback port is taken', async () => {
    const { created, createServer } = fakeServers({ '::1': 'EADDRINUSE' });
    await expect(listenOnLoopback(createServer, 3000, logger)).rejects.toThrow(
      'EADDRINUSE',
    );
    expect(created[0].close).toHaveBeenCalled();
  });

  it('fails when the IPv4 loopback port is taken', async () => {
    const { created, createServer } = fakeServers({
      '127.0.0.1': 'EADDRINUSE',
    });
    await expect(listenOnLoopback(createServer, 3000, logger)).rejects.toThrow(
      'EADDRINUSE',
    );
    expect(created).toHaveLength(1);
  });
});

describe('createLaunchedDaemon', () => {
  const setUp = (stopped: boolean) => {
    const deps = {
      stopTree: jest.fn().mockResolvedValue(stopped),
      tokenUses: { forgetOwnDaemon: jest.fn() },
      logger: { electron: jest.fn() },
    };
    const launched = createLaunchedDaemon(deps);
    return { deps, launched };
  };
  const RUNNING = { pid: 42, exitCode: null, signalCode: null };

  it('offers the daemon as running only until it exits', () => {
    const { launched } = setUp(true);
    expect(launched.running).toBeNull();
    const daemon: { pid: number; exitCode: number | null; signalCode: null } = {
      ...RUNNING,
    };
    launched.track(daemon as never);
    expect(launched.running).toBe(daemon);
    daemon.exitCode = 0;
    expect(launched.running).toBeNull();
    expect(launched.tracked).toBe(true);
  });

  it('has nothing to stop before a daemon is tracked', async () => {
    const { deps, launched } = setUp(true);
    await launched.stop();
    expect(deps.stopTree).not.toHaveBeenCalled();
    expect(deps.tokenUses.forgetOwnDaemon).not.toHaveBeenCalled();
  });

  it('forgets the daemon and its token once its tree is stopped', async () => {
    const { deps, launched } = setUp(true);
    launched.track(RUNNING as never);
    await launched.stop();
    expect(deps.stopTree).toHaveBeenCalledWith(42);
    expect(launched.tracked).toBe(false);
    expect(deps.tokenUses.forgetOwnDaemon).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a clean exit', { exitCode: 0 }],
    ['an exit code', { exitCode: 1 }],
    ['a signal', { signalCode: 'SIGTERM' }],
  ])(
    'forgets a daemon that already exited with %s, without stopping its pid',
    async (_how, exit) => {
      const { deps, launched } = setUp(true);
      launched.track({ ...RUNNING, ...exit } as never);
      await launched.stop();
      expect(deps.stopTree).not.toHaveBeenCalled();
      expect(launched.tracked).toBe(false);
      expect(deps.tokenUses.forgetOwnDaemon).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps the daemon, so quitting tries again, when the stop fails', async () => {
    const { deps, launched } = setUp(false);
    const daemon = { ...RUNNING };
    launched.track(daemon as never);
    await launched.stop();
    expect(launched.running).toBe(daemon);
    expect(deps.tokenUses.forgetOwnDaemon).not.toHaveBeenCalled();
  });

  it('stops sending the token at quit once the daemon that served is stopped', async () => {
    const stop = jest.fn().mockResolvedValue(undefined);
    const tokenUses = createLaunchTokenUses({
      stop,
      holdForLogExports: jest.fn(),
      token: TOKEN,
    });
    const launched = createLaunchedDaemon({
      stopTree: jest.fn().mockResolvedValue(true),
      tokenUses,
      logger: { electron: jest.fn() },
    });
    launched.track(RUNNING as never);
    tokenUses.daemonLaunch('http://localhost:3000').markServing();

    await launched.stop();
    await tokenUses.stopOwn();
    expect(stop).toHaveBeenCalledWith();
  });
});

describe('waitForDevServer', () => {
  const setUp = () => {
    const devServer = makeFakeDaemon();
    const logger = { next: jest.fn() };
    const ready = waitForDevServer(devServer as never, logger);
    const settled = jest.fn();
    ready.then(settled, settled);
    return { devServer, logger, ready, settled };
  };
  const say = (devServer: ReturnType<typeof makeFakeDaemon>, text: string) =>
    devServer.stdout.emit('data', Buffer.from(text));

  it('is not ready on the banner yarn prints before Next listens', async () => {
    const { devServer, settled, logger } = setUp();
    say(devServer, '$ next dev --port 3000\n   ▲ Next.js 15.5.28\n');
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();
    expect(logger.next).toHaveBeenCalledWith(
      expect.stringContaining('next dev'),
    );
  });

  it('fails when the server exits after its banner, before it is ready', async () => {
    const { devServer, ready } = setUp();
    say(devServer, '$ next dev --port 3000\n');
    devServer.emit('exit', 1);
    await expect(ready).rejects.toThrow('Next dev server exited with code 1');
  });

  it('fails when the server cannot be spawned', async () => {
    const { devServer, ready } = setUp();
    devServer.emit(
      'error',
      Object.assign(new Error('ENOENT'), { code: 'ENOENT' }),
    );
    await expect(ready).rejects.toThrow('ENOENT');
  });

  it('is ready once Next reports it, even across output chunks', async () => {
    const { devServer, ready } = setUp();
    say(devServer, '   - Local: http://localhost:3000\n ✓ Rea');
    say(devServer, 'dy in 1.2s\n');
    await expect(ready).resolves.toBeUndefined();
  });

  it('is ready when more than 200 characters follow the ready line in one chunk', async () => {
    const { devServer, ready } = setUp();
    say(devServer, ` ✓ Ready in 1.2s\n${'x'.repeat(500)}`);
    await expect(ready).resolves.toBeUndefined();
  });

  it("logs the dev server's errors", () => {
    const { devServer, logger } = setUp();
    devServer.stderr.emit('data', Buffer.from('Error: something broke\n'));
    expect(logger.next).toHaveBeenCalledWith('Error: something broke');
  });

  describe('start-up deadline', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it.each([
      ['the given deadline', 1000, 1000],
      ['five minutes by default', undefined, 5 * 60 * 1000],
    ])(
      'fails after %s when Next never reports ready',
      async (_name, given, deadline) => {
        const devServer = makeFakeDaemon();
        const ready = waitForDevServer(
          devServer as never,
          { next: jest.fn() },
          given,
        );
        const settled = jest.fn();
        ready.then(settled, settled);
        jest.advanceTimersByTime(deadline - 1);
        await Promise.resolve();
        expect(settled).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        await expect(ready).rejects.toThrow(
          'Next dev server did not start in time',
        );
      },
    );

    it('does not fire once Next is ready', async () => {
      const devServer = makeFakeDaemon();
      const ready = waitForDevServer(
        devServer as never,
        { next: jest.fn() },
        1000,
      );
      say(devServer, ' ✓ Ready in 1s\n');
      await ready;
      jest.advanceTimersByTime(1000);
      devServer.emit('exit', 1);
      await expect(ready).resolves.toBeUndefined();
    });
  });
});

describe('pearlOriginFor', () => {
  it("is Pearl's origin on the given Next port, with no trailing slash", () => {
    expect(pearlOriginFor(3017)).toBe('http://localhost:3017');
  });
});
