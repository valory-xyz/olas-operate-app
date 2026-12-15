import type * as LaunchSequence from '../../../electron/utils/launchSequence';
import { makeFakeDaemon } from '../helpers/fakeDaemon';

const { daemonCommand, launchServices, pearlOriginFor, spawnDaemon } =
  jest.requireActual<typeof LaunchSequence>(
    '../../../electron/utils/launchSequence',
  );

const TOKEN = 'launch-token-value';
const PORT_RANGE = { startPort: 39152, endPort: 65535 };

const startDaemon = () => {
  const daemon = makeFakeDaemon();
  const spawn = jest.fn(() => daemon);
  const logger = { electron: jest.fn(), cli: jest.fn() };
  const started = spawnDaemon({
    spawn: spawn as never,
    command: 'pearl_x64',
    args: ['daemon', '--port=8765'],
    options: { env: { PATH: '/usr/bin' } },
    launchConfig: { token: TOKEN, allowed_origin: 'http://localhost:3000' },
    logger,
  });
  return { ...started, fake: daemon, spawn, logger };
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

  it('dev runs the daemon through uv with the same arguments', () => {
    expect(
      daemonCommand({
        runner: { kind: 'dev' },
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
      options: undefined,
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

  it('returns the spawned daemon', () => {
    const { daemon, fake } = startDaemon();
    expect(daemon).toBe(fake);
  });

  describe('onServing', () => {
    const startWithOnServing = () => {
      const fake = makeFakeDaemon();
      const onServing = jest.fn();
      const { ready } = spawnDaemon({
        spawn: jest.fn(() => fake) as never,
        command: 'pearl_x64',
        args: [],
        options: undefined,
        launchConfig: { token: TOKEN, allowed_origin: 'http://localhost:3000' },
        onServing,
        logger: { electron: jest.fn(), cli: jest.fn() },
      });
      return { fake, onServing, ready };
    };

    it('is called once the daemon serves, before ready resolves', async () => {
      const { fake, onServing, ready } = startWithOnServing();
      expect(onServing).not.toHaveBeenCalled();
      fake.stderr.emit(
        'data',
        Buffer.from('INFO: Uvicorn running on https://'),
      );
      await ready;
      expect(onServing).toHaveBeenCalledTimes(1);
    });

    it('is not called when the daemon cannot bind its port', async () => {
      const { fake, onServing, ready } = startWithOnServing();
      fake.stderr.emit(
        'data',
        Buffer.from('ERROR: error while attempting to bind on address'),
      );
      await expect(ready).rejects.toThrow('port already in use');
      expect(onServing).not.toHaveBeenCalled();
    });

    it('is not called when the daemon exits first', async () => {
      const { fake, onServing, ready } = startWithOnServing();
      fake.emit('exit', 1, null);
      await expect(ready).rejects.toThrow('Middleware exited with code 1');
      expect(onServing).not.toHaveBeenCalled();
    });
  });

  it('is ready once the daemon serves', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn running on https://'));
    await expect(ready).resolves.toBeUndefined();
  });

  it('fails the launch when the daemon cannot bind its port', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit(
      'data',
      Buffer.from(
        'ERROR: [Errno 98] error while attempting to bind on address',
      ),
    );
    await expect(ready).rejects.toThrow('Middleware port already in use');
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
      await expect(ready).rejects.toThrow(
        `Middleware exited with code ${code}`,
      );
      expect(logger.electron).toHaveBeenCalledWith(
        `Middleware exited (code ${code}, signal null)`,
      );
    },
  );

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
      isPortAvailable: jest.fn(
        record('isPortAvailable', (port: number) => !busyPorts.includes(port)),
      ),
      findAvailablePort: jest.fn(
        record('findAvailablePort', () => freePorts.shift()),
      ),
      portRange: PORT_RANGE,
      stopBackend: jest.fn(record('stopBackend')),
      freeMiddlewarePort: jest.fn(record('freeMiddlewarePort')),
      startDaemon: jest.fn(record('startDaemon')),
      startFrontend: jest.fn(record('startFrontend')),
    };
    return { steps, calls, launch: () => launchServices(steps) };
  };

  it('production stops and frees the middleware before probing ports, then starts the daemon and the frontend', async () => {
    const { calls, launch } = run();
    await launch();
    expect(calls).toEqual([
      'stopBackend',
      'freeMiddlewarePort',
      'isPortAvailable',
      'startDaemon',
      'startFrontend',
    ]);
  });

  it('dev stops a leftover middleware but never kills a port holder', async () => {
    const { steps, calls, launch } = run({ isMiddlewarePortMovable: true });
    await launch();
    expect(steps.freeMiddlewarePort).not.toHaveBeenCalled();
    expect(calls.indexOf('stopBackend')).toBeLessThan(
      calls.indexOf('isPortAvailable'),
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
    });
  });

  it('does not start the frontend when the daemon fails to start', async () => {
    const { steps, launch } = run();
    steps.startDaemon.mockRejectedValueOnce(new Error('Middleware exited'));
    await expect(launch()).rejects.toThrow('Middleware exited');
    expect(steps.startFrontend).not.toHaveBeenCalled();
  });
});

describe('pearlOriginFor', () => {
  it("is Pearl's origin on the given Next port, with no trailing slash", () => {
    expect(pearlOriginFor(3017)).toBe('http://localhost:3017');
  });
});
