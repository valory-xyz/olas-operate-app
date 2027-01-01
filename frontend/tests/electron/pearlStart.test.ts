import { EventEmitter } from 'events';

import type * as LaunchSequence from '../../../electron/utils/launchSequence';
import type * as PearlStart from '../../../electron/utils/pearlStart';
import { makeFakeDaemon } from '../helpers/fakeDaemon';
import { loadSplashPreload } from '../helpers/loadPreload';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const { createPearlStart } = jest.requireActual<typeof PearlStart>(
  '../../../electron/utils/pearlStart',
);
const { launchServices } = jest.requireActual<typeof LaunchSequence>(
  '../../../electron/utils/launchSequence',
);

const setup = () => {
  const splash = { show: jest.fn(), webContents: { send: jest.fn() } };
  const deps = {
    getSplashWindow: () => splash as never,
    closeMainWindow: jest.fn(),
    createTray: jest.fn(),
    stopDaemon: jest.fn().mockResolvedValue(undefined),
    logger: { electron: jest.fn() },
  };
  return { start: createPearlStart(deps), deps, splash };
};

const diskFull = () =>
  Object.assign(new Error('no space left'), { code: 'ENOSPC' });

/** Lets a failure that nothing awaits finish its clean-up. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('createPearlStart', () => {
  it('shows a failure in the splash, with the tray there and the rest closed', async () => {
    const { start, deps, splash } = setup();
    await start.run(async () => {
      throw diskFull();
    });
    expect(splash.webContents.send.mock.calls).toEqual([
      ['start-failure', { code: 'DISK_FULL' }],
    ]);
    expect(splash.show).toHaveBeenCalledTimes(1);
    expect(deps.closeMainWindow).toHaveBeenCalledTimes(1);
    expect(deps.createTray).toHaveBeenCalledTimes(1);
    expect(deps.stopDaemon).toHaveBeenCalledTimes(1);
  });

  it('fails when the middleware stops after it serves but before Pearl has loaded', async () => {
    const { start, splash } = setup();
    const daemon = makeFakeDaemon();
    await start.run(async () => start.watchDaemon(daemon as never));
    daemon.emit('exit', 1, null);
    await settle();
    expect(splash.webContents.send.mock.calls).toEqual([
      ['start-failure', { code: 'PART_STOPPED' }],
    ]);
  });

  it('shows nothing when the middleware stops once Pearl has loaded', async () => {
    const { start, deps, splash } = setup();
    const daemon = makeFakeDaemon();
    await start.run(async () => start.watchDaemon(daemon as never));
    start.markLoaded();
    daemon.emit('exit', 1, null);
    await settle();
    expect(splash.webContents.send).not.toHaveBeenCalled();
    expect(deps.stopDaemon).not.toHaveBeenCalled();
    expect(deps.logger.electron).not.toHaveBeenCalled();
  });

  it('closes the main window and adds the tray without waiting for the middleware to stop', async () => {
    const { start, deps } = setup();
    deps.stopDaemon.mockReturnValue(new Promise(() => undefined));
    void start.run(async () => {
      throw diskFull();
    });
    await settle();
    expect(deps.stopDaemon).toHaveBeenCalledTimes(1);
    expect(deps.closeMainWindow).toHaveBeenCalledTimes(1);
    expect(deps.createTray).toHaveBeenCalledTimes(1);
  });

  it('shows the reason the frontend failed, not the middleware stopped after it', async () => {
    const { start, deps, splash } = setup();
    const daemon = makeFakeDaemon();
    deps.stopDaemon.mockImplementation(async () => {
      daemon.emit('exit', null, 'SIGTERM');
    });
    await start.run(() =>
      launchServices({
        ports: { operate: 8765, next: 3000 },
        isMiddlewarePortMovable: false,
        isPortUsable: async () => true,
        findAvailablePort: async () => 39200,
        portRange: { startPort: 39152, endPort: 65535 },
        stopBackend: async () => undefined,
        freeMiddlewarePort: async () => undefined,
        startDaemon: async () => start.watchDaemon(daemon as never),
        startFrontend: async () => {
          throw diskFull();
        },
      } as never),
    );
    expect(deps.stopDaemon).toHaveBeenCalledTimes(1);
    expect(splash.webContents.send.mock.calls).toEqual([
      ['start-failure', { code: 'DISK_FULL' }],
    ]);
    expect(deps.logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('no space left'),
    );
  });
});

describe('a failure sent to the splash', () => {
  it('reaches its page through the bridge, until it stops listening', async () => {
    const { start, splash } = setup();
    const ipcRenderer = new EventEmitter();
    splash.webContents.send.mockImplementation((channel, ...args) =>
      ipcRenderer.emit(channel, {}, ...args),
    );
    const { onStartFailure } = loadSplashPreload(ipcRenderer) as {
      onStartFailure: (callback: jest.Mock) => () => void;
    };
    const showFailure = jest.fn();
    const stopListening = onStartFailure(showFailure);

    await start.run(async () => {
      throw diskFull();
    });
    stopListening();
    await start.run(async () => undefined);

    expect(splash.webContents.send).toHaveBeenCalledTimes(2);
    expect(showFailure.mock.calls).toEqual([[{ code: 'DISK_FULL' }]]);
  });
});
