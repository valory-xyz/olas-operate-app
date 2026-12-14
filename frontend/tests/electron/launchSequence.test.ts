import { EventEmitter } from 'events';

import type * as LaunchSequence from '../../../electron/utils/launchSequence';

const { spawnDaemon, launchServices } = jest.requireActual<
  typeof LaunchSequence
>('../../../electron/utils/launchSequence');

const TOKEN = 'launch-token-value';
const PORT_RANGE = { startPort: 39152, endPort: 65535 };

const fakeDaemon = () =>
  Object.assign(new EventEmitter(), {
    pid: 4242,
    stdin: Object.assign(new EventEmitter(), {
      write: jest.fn(),
      end: jest.fn(),
    }),
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });

const startDaemon = (options?: object) => {
  const daemon = fakeDaemon();
  const spawn = jest.fn(() => daemon);
  const logger = { electron: jest.fn(), cli: jest.fn() };
  const args = ['daemon', '--port=8765'];
  const started = spawnDaemon({
    spawn: spawn as never,
    command: 'pearl_x64',
    args,
    options,
    launchConfig: { token: TOKEN, allowed_origin: 'http://localhost:3000' },
    logger,
  });
  return { ...started, fake: daemon, spawn, logger, args };
};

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

  it('returns the spawned daemon', () => {
    const { daemon, fake } = startDaemon();
    expect(daemon).toBe(fake);
  });

  it('is ready once the daemon serves', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn running on https://'));
    await expect(ready).resolves.toEqual({ running: true, error: null });
  });

  it('reports a port already in use', async () => {
    const { ready, fake } = startDaemon();
    fake.stderr.emit(
      'data',
      Buffer.from(
        'ERROR: [Errno 98] error while attempting to bind on address',
      ),
    );
    await expect(ready).resolves.toEqual({
      running: false,
      error: 'Port already in use',
    });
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

  it('daemon exit surfaces start-up error', async () => {
    const { ready, fake } = startDaemon();
    fake.emit('exit', 1, null);
    await expect(ready).rejects.toThrow('Middleware exited with code 1');
  });

  it('token absent from spawn args, env and logs', () => {
    const env = { PATH: '/usr/bin' };
    const { spawn, fake, logger } = startDaemon({ env });
    fake.stderr.emit('data', Buffer.from('INFO: Uvicorn running on https://'));
    fake.stdout.emit('data', Buffer.from('started'));
    fake.emit('exit', 0, null);

    expect(JSON.stringify(spawn.mock.calls)).not.toContain(TOKEN);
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
    const steps = {
      ports: { operate: 8765, next: 3000 },
      isMiddlewarePortMovable,
      isPortAvailable: jest.fn(
        async (port: number) => !busyPorts.includes(port),
      ),
      findAvailablePort: jest.fn(async () => {
        calls.push('findAvailablePort');
        return freePorts.shift()!;
      }),
      portRange: PORT_RANGE,
      stopLeftoverBackend: jest.fn(async () => {
        calls.push('stopLeftoverBackend');
      }),
      startDaemon: jest.fn(async () => {
        calls.push('startDaemon');
      }),
      startFrontend: jest.fn(async () => {
        calls.push('startFrontend');
      }),
    };
    return { steps, calls, launch: () => launchServices(steps) };
  };

  it('stops a leftover middleware, then starts the daemon, then the frontend', async () => {
    const { calls, launch } = run();
    await launch();
    expect(calls).toEqual([
      'stopLeftoverBackend',
      'startDaemon',
      'startFrontend',
    ]);
  });

  it('picks the fallback Next port before the daemon starts, and hands it over', async () => {
    const { steps, calls, launch } = run({ busyPorts: [3000] });
    await expect(launch()).resolves.toEqual({ operate: 8765, next: 39200 });

    expect(calls.indexOf('findAvailablePort')).toBeLessThan(
      calls.indexOf('startDaemon'),
    );
    expect(steps.startDaemon).toHaveBeenCalledWith({
      operate: 8765,
      next: 39200,
    });
    expect(steps.findAvailablePort).toHaveBeenCalledWith({
      ...PORT_RANGE,
      excludePorts: [8765],
    });
  });

  it('keeps a fixed middleware port even when it is busy', async () => {
    const { steps, launch } = run({ busyPorts: [8765] });
    await launch();
    expect(steps.startDaemon).toHaveBeenCalledWith({
      operate: 8765,
      next: 3000,
    });
    expect(steps.findAvailablePort).not.toHaveBeenCalled();
  });

  it('moves a movable middleware port, and keeps Next off it', async () => {
    const { steps, launch } = run({
      busyPorts: [8765, 3000],
      isMiddlewarePortMovable: true,
    });
    await launch();
    expect(steps.startDaemon).toHaveBeenCalledWith({
      operate: 39200,
      next: 39201,
    });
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
