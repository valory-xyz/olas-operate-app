import type * as LaunchConfig from '../../../electron/utils/launchConfig';
import { makeFakeDaemon } from '../helpers/fakeDaemon';

const { createLaunchToken, buildLaunchConfig, sendLaunchConfig } =
  jest.requireActual<typeof LaunchConfig>(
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

describe('sendLaunchConfig', () => {
  it('writes one JSON line to stdin and ends it', () => {
    const daemon = makeFakeDaemon();
    const onFailure = jest.fn();
    const config = buildLaunchConfig('tok', 'http://localhost:3000');

    sendLaunchConfig(
      daemon as never,
      config,
      { electron: jest.fn() },
      onFailure,
    );

    expect(daemon.stdin.write).toHaveBeenCalledTimes(1);
    const line = daemon.stdin.write.mock.calls[0][0] as string;
    expect(line.endsWith('\n')).toBe(true);
    expect(line.slice(0, -1)).not.toContain('\n');
    expect(JSON.parse(line)).toEqual(config);
    expect(daemon.stdin.end).toHaveBeenCalledTimes(1);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('fails the launch when stdin errors, logging only the error code', () => {
    const daemon = makeFakeDaemon();
    const logger = { electron: jest.fn() };
    const onFailure = jest.fn();
    sendLaunchConfig(
      daemon as never,
      buildLaunchConfig('tok', 'http://localhost:3000'),
      logger,
      onFailure,
    );

    const brokenPipe = Object.assign(new Error('write EPIPE tok'), {
      code: 'EPIPE',
    });
    expect(() => daemon.stdin.emit('error', brokenPipe)).not.toThrow();

    expect(onFailure).toHaveBeenCalledWith(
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
