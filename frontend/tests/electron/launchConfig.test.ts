import { EventEmitter } from 'events';

import type * as LaunchConfig from '../../../electron/utils/launchConfig';

const {
  createLaunchToken,
  buildLaunchConfig,
  writeLaunchConfig,
  sendLaunchConfig,
} = jest.requireActual<typeof LaunchConfig>(
  '../../../electron/utils/launchConfig',
);

describe('createLaunchToken', () => {
  it('is 32 random bytes as URL-safe base64 (43 chars)', () => {
    const token = createLaunchToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('is different on every launch', () => {
    expect(createLaunchToken()).not.toBe(createLaunchToken());
  });
});

describe('buildLaunchConfig', () => {
  it('carries the token and the given origin', () => {
    expect(buildLaunchConfig('t', 'http://localhost:3017')).toEqual({
      token: 't',
      allowed_origin: 'http://localhost:3017',
    });
  });
});

describe('writeLaunchConfig', () => {
  it('writes one JSON line to stdin and ends it', () => {
    const daemon = { stdin: { write: jest.fn(), end: jest.fn() } };
    const config = buildLaunchConfig('tok', 'http://localhost:3000');

    writeLaunchConfig(daemon as never, config);

    expect(daemon.stdin.write).toHaveBeenCalledTimes(1);
    const line = daemon.stdin.write.mock.calls[0][0] as string;
    expect(line.endsWith('\n')).toBe(true);
    expect(line.slice(0, -1)).not.toContain('\n');
    expect(JSON.parse(line)).toEqual(config);
    expect(daemon.stdin.end).toHaveBeenCalledTimes(1);
  });
});

describe('sendLaunchConfig', () => {
  const fakeDaemon = () =>
    Object.assign(new EventEmitter(), {
      stdin: Object.assign(new EventEmitter(), {
        write: jest.fn(),
        end: jest.fn(),
      }),
    });

  it('writes the config line, ends stdin, and fails the launch on exit', () => {
    const daemon = fakeDaemon();
    const logger = { electron: jest.fn() };
    const onExit = jest.fn();
    const config = buildLaunchConfig('tok', 'http://localhost:3000');

    sendLaunchConfig(daemon as never, config, logger, onExit);

    expect(JSON.parse(daemon.stdin.write.mock.calls[0][0])).toEqual(config);
    expect(daemon.stdin.end).toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();

    daemon.emit('exit', 1, null);

    expect(onExit).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Middleware exited with code 1' }),
    );
    expect(logger.electron).toHaveBeenCalledWith(
      'Middleware exited (code 1, signal null)',
    );
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain('tok');
  });

  it('fails the launch on a clean exit too', () => {
    const daemon = fakeDaemon();
    const onExit = jest.fn();
    sendLaunchConfig(
      daemon as never,
      buildLaunchConfig('tok', 'http://localhost:3000'),
      { electron: jest.fn() },
      onExit,
    );
    daemon.emit('exit', 0, null);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('fails the launch when stdin errors, logging only the error code', () => {
    const daemon = fakeDaemon();
    const logger = { electron: jest.fn() };
    const onExit = jest.fn();
    sendLaunchConfig(
      daemon as never,
      buildLaunchConfig('tok', 'http://localhost:3000'),
      logger,
      onExit,
    );

    const brokenPipe = Object.assign(new Error('write EPIPE tok'), {
      code: 'EPIPE',
    });
    expect(() => daemon.stdin.emit('error', brokenPipe)).not.toThrow();

    expect(onExit).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Could not send the launch config (EPIPE)',
      }),
    );
    expect(logger.electron).toHaveBeenCalledWith(
      'Could not send the launch config (EPIPE)',
    );
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain('tok');
  });
});
