import { EventEmitter } from 'events';
import { readFileSync } from 'fs';
import { join } from 'path';

import type * as LaunchSequence from '../../../electron/utils/launchSequence';
import type * as PearlStart from '../../../electron/utils/pearlStart';
import { makeFakeDaemon } from '../helpers/fakeDaemon';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const { createPearlStart } = jest.requireActual<typeof PearlStart>(
  '../../../electron/utils/pearlStart',
);
const { launchServices } = jest.requireActual<typeof LaunchSequence>(
  '../../../electron/utils/launchSequence',
);

const makeWindow = (isMinimized = false) => ({
  isMinimized: () => isMinimized,
  restore: jest.fn(),
  show: jest.fn(),
  webContents: { send: jest.fn() },
});

const setup = () => {
  const splash = makeWindow();
  const main = makeWindow();
  const windows = { splash, main: main as typeof main | null };
  const deps = {
    getSplashWindow: () => splash as never,
    getActiveWindow: () => (windows.main ?? splash) as never,
    closeMainWindow: jest.fn(() => {
      windows.main = null;
    }),
    createTray: jest.fn(),
    stopDaemon: jest.fn().mockResolvedValue(undefined),
    logger: { electron: jest.fn() },
  };
  return { start: createPearlStart(deps), deps, splash, main };
};

const diskFull = () =>
  Object.assign(new Error('no space left'), { code: 'ENOSPC' });

/** Lets a failure that nothing awaits finish its clean-up. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('createPearlStart', () => {
  it('shows a failure in the splash, with the tray there and the rest closed', async () => {
    const { start, deps, splash, main } = setup();
    await start.run(async () => {
      throw diskFull();
    });
    expect(splash.webContents.send.mock.calls).toEqual([
      ['start-failure', { code: 'DISK_FULL' }],
    ]);
    expect(splash.show).toHaveBeenCalledTimes(1);
    expect(main.show).not.toHaveBeenCalled();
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
  });

  it('brings the splash forward when Pearl is opened again after a failed start', async () => {
    const { start, splash } = setup();
    await start.run(async () => {
      throw diskFull();
    });
    splash.show.mockClear();
    start.showActiveWindow();
    expect(splash.show).toHaveBeenCalledTimes(1);
  });

  it('restores a minimized window when Pearl is opened again', () => {
    const { deps } = setup();
    const minimized = makeWindow(true);
    const start = createPearlStart({
      ...deps,
      getActiveWindow: () => minimized as never,
    });
    start.showActiveWindow();
    expect(minimized.restore).toHaveBeenCalledTimes(1);
    expect(minimized.show).not.toHaveBeenCalled();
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

describe('the start-failure channel', () => {
  it('is the one the splash listens to', () => {
    const preload = readFileSync(
      join(__dirname, '../../../electron/preload-splash.js'),
      'utf8',
    );
    const listened = [...preload.matchAll(/ipcRenderer\.on\('([^']+)'/g)].map(
      (match) => match[1],
    );
    expect(listened).toContain('start-failure');
  });
});

describe("the tray's Quit", () => {
  it('quits Pearl', () => {
    const quit = jest.fn();
    const buildFromTemplate = jest.fn();
    const image = { resize: () => image, setTemplateImage: jest.fn() } as {
      resize: () => unknown;
      setTemplateImage: jest.Mock;
    };
    class FakeTray extends EventEmitter {
      setContextMenu = jest.fn();
      setToolTip = jest.fn();
    }
    jest.doMock(
      'electron',
      () => ({
        app: { getAppPath: () => '/app', quit },
        Menu: { buildFromTemplate },
        Tray: FakeTray,
        ipcMain: { on: jest.fn() },
        nativeImage: { createFromPath: () => image },
        nativeTheme: {},
      }),
      { virtual: true },
    );
    jest.doMock('../../../electron/logger', () => ({
      logger: { electron: jest.fn() },
    }));
    jest.isolateModules(() => {
      const { PearlTray } = jest.requireActual(
        '../../../electron/components/PearlTray',
      );
      new PearlTray(() => null);
    });
    const items = buildFromTemplate.mock.calls[0][0] as {
      label: string;
      click: () => void;
    }[];
    items.find(({ label }) => label === 'Quit')?.click();
    expect(quit).toHaveBeenCalledTimes(1);
  });
});
