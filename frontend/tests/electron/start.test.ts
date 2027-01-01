import type * as StartModule from '../../../electron/utils/start';
import { deferred } from '../helpers/deferred';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const { createStart } = jest.requireActual<typeof StartModule>(
  '../../../electron/utils/start',
);

const LIMIT_MS = 5 * 60 * 1000;
const never = () => new Promise<void>(() => undefined);

const setup = () => {
  const showFailure = jest.fn();
  const closeMainWindow = jest.fn();
  const createTray = jest.fn();
  const stopDaemon = jest.fn().mockResolvedValue(undefined);
  const logger = { electron: jest.fn() };
  const start = createStart({
    showFailure,
    cleanUpSteps: { closeMainWindow, createTray, stopDaemon },
    logger,
  });
  return {
    start,
    showFailure,
    closeMainWindow,
    createTray,
    stopDaemon,
    logger,
  };
};

describe('createStart', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows a failed launch once and cleans up', async () => {
    const { start, showFailure, closeMainWindow, createTray, stopDaemon } =
      setup();
    await start.run(async () => {
      throw Object.assign(new Error('write'), { code: 'ENOSPC' });
    });
    await start.fail(new Error('the middleware stopped'));
    await jest.advanceTimersByTimeAsync(LIMIT_MS);

    expect(showFailure.mock.calls).toEqual([[{ code: 'DISK_FULL' }]]);
    for (const step of [closeMainWindow, createTray, stopDaemon]) {
      expect(step).toHaveBeenCalledTimes(1);
    }
  });

  it('shows the failure before it cleans up', async () => {
    const { start, showFailure, closeMainWindow } = setup();
    await start.run(async () => {
      throw new Error('failed');
    });
    expect(showFailure.mock.invocationCallOrder[0]).toBeLessThan(
      closeMainWindow.mock.invocationCallOrder[0],
    );
  });

  it('shows the failure again when asked to start after it, without launching', async () => {
    const { start, showFailure, stopDaemon } = setup();
    await start.run(async () => {
      throw Object.assign(new Error('write'), { code: 'ENOSPC' });
    });
    const launch = jest.fn();
    await start.run(launch);
    expect(launch).not.toHaveBeenCalled();
    expect(showFailure.mock.calls).toEqual([
      [{ code: 'DISK_FULL' }],
      [{ code: 'DISK_FULL' }],
    ]);
    expect(stopDaemon).toHaveBeenCalledTimes(1);
  });

  it('logs an error that comes after the failure, but not the end of the launch itself', async () => {
    const { start, logger } = setup();
    const launched = deferred<void>();
    const run = start.run(async () => {
      await launched.promise;
      start.assertRunning();
    });
    await start.fail(new Error('first'));
    launched.resolve();
    await run;
    expect(logger.electron).toHaveBeenCalledTimes(1);
    await start.fail(new Error('second'));
    expect(logger.electron).toHaveBeenLastCalledWith(
      expect.stringContaining('After the failed start: Error: second'),
    );
  });

  it('fails after 5 minutes when the main window has not loaded', async () => {
    const { start, showFailure, stopDaemon } = setup();
    await start.run(async () => undefined);
    await jest.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(showFailure).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(showFailure.mock.calls).toEqual([[{ code: 'TIMEOUT' }]]);
    expect(stopDaemon).toHaveBeenCalledTimes(1);
  });

  it('keeps a launch that is still going from starting more after the limit', async () => {
    const { start } = setup();
    const launched = deferred<void>();
    const startDaemon = jest.fn();
    const run = start.run(async () => {
      await launched.promise;
      start.assertRunning();
      startDaemon();
    });
    await jest.advanceTimersByTimeAsync(LIMIT_MS);
    launched.resolve();
    await run;
    expect(startDaemon).not.toHaveBeenCalled();
  });

  it('shows no failure once the main window has loaded', async () => {
    const { start, showFailure, stopDaemon } = setup();
    await start.run(async () => undefined);
    await jest.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(start.markLoaded()).toBe(true);
    await jest.advanceTimersByTimeAsync(1);
    await start.fail(new Error('the middleware stopped'));
    expect(showFailure).not.toHaveBeenCalled();
    expect(stopDaemon).not.toHaveBeenCalled();
  });

  it('does not count a window that loads after the failure', async () => {
    const { start } = setup();
    await start.run(async () => {
      throw new Error('failed');
    });
    expect(start.markLoaded()).toBe(false);
  });

  it('shows nothing while Pearl quits', async () => {
    const { start, showFailure } = setup();
    void start.run(never);
    start.cancel();
    expect(jest.getTimerCount()).toBe(0);
    await start.fail(new Error('the middleware stopped'));
    await jest.advanceTimersByTimeAsync(LIMIT_MS);
    expect(showFailure).not.toHaveBeenCalled();
    expect(start.assertRunning).toThrow('The start is cancelled');
  });

  it('does not launch once Pearl quits', async () => {
    const { start } = setup();
    const launch = jest.fn();
    start.cancel();
    await start.run(launch);
    expect(launch).not.toHaveBeenCalled();
  });

  it('launches once, whenever it is asked again', async () => {
    const { start, showFailure } = setup();
    const launched = deferred<void>();
    const launch = jest.fn(() => launched.promise);
    const run = start.run(launch);
    await start.run(launch);
    launched.resolve();
    await run;
    await start.run(launch);
    start.markLoaded();
    await start.run(launch);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(showFailure).not.toHaveBeenCalled();
  });

  it('logs the cause of a failure, also in the clean-up', async () => {
    const { start, closeMainWindow, logger } = setup();
    closeMainWindow.mockImplementation(() => {
      throw new Error('no window', { cause: new Error('destroyed') });
    });
    await start.run(async () => {
      throw new Error('port in use', { cause: new Error('listen EACCES') });
    });
    await start.fail(new Error('late', { cause: new Error('EPIPE') }));
    expect(logger.electron.mock.calls.flat()).toEqual([
      expect.stringContaining('\nCaused by: Error: listen EACCES'),
      expect.stringContaining('\nCaused by: Error: destroyed'),
      expect.stringContaining('\nCaused by: Error: EPIPE'),
    ]);
  });

  it('still stops the middleware when an earlier step fails', async () => {
    const { start, closeMainWindow, stopDaemon, logger } = setup();
    closeMainWindow.mockImplementation(() => {
      throw new Error('no window');
    });
    await start.run(async () => {
      throw new Error('failed');
    });
    expect(stopDaemon).toHaveBeenCalledTimes(1);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining(
        'After the failed start, closeMainWindow failed: Error: no window',
      ),
    );
  });
});
