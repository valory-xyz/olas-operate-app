import type * as LaunchConfig from '../../../electron/utils/launchConfig';
import { makeFakeDaemon } from '../helpers/fakeDaemon';

const { checkTokenRequired, createLaunchTokenUses, sendLaunchConfig } =
  jest.requireActual<typeof LaunchConfig>(
    '../../../electron/utils/launchConfig',
  );

describe('sendLaunchConfig', () => {
  it('writes one JSON line to stdin and ends it', () => {
    const daemon = makeFakeDaemon();
    const onFailure = jest.fn();
    const config = { token: 'tok', allowed_origin: 'http://localhost:3000' };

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
      { token: 'tok', allowed_origin: 'http://localhost:3000' },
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

describe('createLaunchTokenUses', () => {
  const setUp = () => {
    const stop = jest.fn().mockResolvedValue(undefined);
    return {
      stop,
      uses: createLaunchTokenUses({ stop, holdForLogExports: jest.fn() }),
    };
  };

  it('a new 43-character URL-safe token every launch', () => {
    const first = setUp().uses.daemonLaunch('http://localhost:3000').config
      .token;
    const second = setUp().uses.daemonLaunch('http://localhost:3000').config
      .token;
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).not.toBe(first);
  });

  it('gives the daemon, the main window and /shutdown the same token', async () => {
    const { stop, uses } = setUp();
    const { config, markServing } = uses.daemonLaunch('http://localhost:3000');
    const daemonToken = config.token;
    const headerToken = uses.mainWindow({
      pearlOrigin: 'http://localhost:3000',
      middlewareOrigin: 'https://localhost:8765',
    }).token;

    markServing();
    await uses.stopOwn();

    expect(headerToken).toBe(daemonToken);
    expect(stop).toHaveBeenCalledWith(daemonToken);
  });

  it('keeps each use on its own origin', () => {
    const uses = createLaunchTokenUses({
      stop: jest.fn(),
      holdForLogExports: jest.fn(),
      token: 'tok',
    });
    expect(uses.daemonLaunch('http://localhost:3017').config).toEqual({
      token: 'tok',
      allowed_origin: 'http://localhost:3017',
    });
    expect(
      uses.mainWindow({
        pearlOrigin: 'http://localhost:3017',
        middlewareOrigin: 'https://localhost:8765',
      }),
    ).toEqual({
      pearlOrigin: 'http://localhost:3017',
      middlewareOrigin: 'https://localhost:8765',
      token: 'tok',
    });
  });

  it('gives log exports the token the daemon is launched with, at once', () => {
    const hold = jest.fn();
    const uses = createLaunchTokenUses({
      stop: jest.fn(),
      holdForLogExports: hold,
    });

    expect(hold).toHaveBeenCalledTimes(1);
    expect(hold).toHaveBeenCalledWith(
      uses.daemonLaunch('http://localhost:3000').config.token,
    );
  });

  it('cannot be created without a place to hold the token for log exports', () => {
    expect(() =>
      createLaunchTokenUses({ stop: jest.fn() } as unknown as Parameters<
        typeof createLaunchTokenUses
      >[0]),
    ).toThrow('createLaunchTokenUses needs holdForLogExports');
  });

  it('stops a leftover middleware with no token', async () => {
    const { stop, uses } = setUp();
    uses.daemonLaunch('http://localhost:3000').markServing();
    await uses.stopLeftover();
    expect(stop).toHaveBeenCalledWith();
  });

  it('stops with no token when no daemon of this launch is serving', async () => {
    const { stop, uses } = setUp();
    await uses.stopOwn();
    expect(stop).toHaveBeenCalledWith();
  });

  it('stops with no token when the daemon was handed its config but never served', async () => {
    const { stop, uses } = setUp();
    uses.daemonLaunch('http://localhost:3000');
    await uses.stopOwn();
    expect(stop).toHaveBeenCalledWith();
  });
  it('stops with no token once the daemon that served is stopped', async () => {
    const { stop, uses } = setUp();
    uses.daemonLaunch('http://localhost:3000').markServing();
    uses.forgetOwnDaemon();
    await uses.stopOwn();
    expect(stop).toHaveBeenCalledWith();
  });
});

describe('checkTokenRequired', () => {
  const BACKEND = 'https://localhost:8765';
  const check = (requestStatus: jest.Mock) => {
    const logger = { electron: jest.fn() };
    return {
      logger,
      result: checkTokenRequired({
        backendUrl: BACKEND,
        requestStatus,
        logger,
      }),
    };
  };

  it('passes, silently, when a request without the token gets 401', async () => {
    const requestStatus = jest.fn().mockResolvedValue(401);
    const { logger, result } = check(requestStatus);
    await expect(result).resolves.toBe(true);
    expect(requestStatus).toHaveBeenCalledWith(`${BACKEND}/api`);
    expect(logger.electron).not.toHaveBeenCalled();
  });

  it.each([200, 403, 500])(
    'logs an error when a request without the token gets %i',
    async (status) => {
      const { logger, result } = check(jest.fn().mockResolvedValue(status));
      await expect(result).resolves.toBe(false);
      expect(logger.electron).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`^ERROR: .* answered ${status}\\)$`)),
      );
    },
  );

  it('logs an error, and does not reject, when the check request fails', async () => {
    const { logger, result } = check(
      jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
        ),
    );
    await expect(result).resolves.toBe(false);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringMatching(/^ERROR: could not check .*\(ECONNREFUSED\)$/),
    );
  });
});
