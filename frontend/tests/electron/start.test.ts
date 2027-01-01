import type * as StartModule from '../../../electron/utils/start';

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
    cleanUpSteps: [closeMainWindow, createTray, stopDaemon],
    logger,
  });
  return { start, showFailure, closeMainWindow, createTray, stopDaemon };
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
    let continueLaunch = () => {};
    const startDaemon = jest.fn();
    const run = start.run(async () => {
      await new Promise<void>((resolve) => {
        continueLaunch = resolve;
      });
      start.assertRunning();
      startDaemon();
    });
    await jest.advanceTimersByTimeAsync(LIMIT_MS);
    continueLaunch();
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

  it('launches once, however often it is asked', async () => {
    const { start } = setup();
    const launch = jest.fn().mockResolvedValue(undefined);
    await start.run(launch);
    await start.run(launch);
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it('still stops the middleware when an earlier step fails', async () => {
    const { start, closeMainWindow, stopDaemon } = setup();
    closeMainWindow.mockImplementation(() => {
      throw new Error('no window');
    });
    await start.run(async () => {
      throw new Error('failed');
    });
    expect(stopDaemon).toHaveBeenCalledTimes(1);
  });
});
