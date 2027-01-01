import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

import type * as MainWindow from '../../../electron/windows/mainWindow';
import type * as OnRamp from '../../../electron/windows/onRamp';
import type * as Splash from '../../../electron/windows/splashWindow';
import type * as Terms from '../../../electron/windows/termsAndConditions';
import type * as Web3Auth from '../../../electron/windows/web3auth';
import type * as SwapOwner from '../../../electron/windows/web3authSwapOwner';
import { loadPreload } from '../helpers/loadPreload';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });
jest.mock(
  'electron',
  () => ({
    BrowserWindow: Object.assign(
      jest.fn().mockImplementation(() => {
        const window = {
          destroyed: false,
          isDestroyed: () => window.destroyed,
          destroy: () => {
            window.destroyed = true;
          },
          loadURL: jest.fn().mockResolvedValue(undefined),
          on: jest.fn(),
          show: jest.fn(),
          webContents: {
            on: jest.fn(),
            setWindowOpenHandler: jest.fn(),
            getURL: jest.fn(),
          },
        };
        return window;
      }),
      { getAllWindows: jest.fn(() => []) },
    ),
    shell: { openExternal: jest.fn().mockResolvedValue(undefined) },
    systemPreferences: { askForMediaAccess: jest.fn() },
  }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const { BrowserWindow, shell } = jest.requireMock('electron');
const WINDOWS = '../../../electron/windows';

const partitionOfLastWindow = () =>
  BrowserWindow.mock.calls.at(-1)[0].webPreferences.partition;

/** Runs `webContents`' will-navigate and will-redirect guards on `url`; one blocked flag per event. */
const navigationBlocks = (webContents: { on: jest.Mock }, url: string) => {
  const handlers = Object.fromEntries(webContents.on.mock.calls);
  return ['will-navigate', 'will-redirect'].map((eventName) => {
    const event = { preventDefault: jest.fn() };
    handlers[eventName](event, url);
    return event.preventDefault.mock.calls.length > 0;
  });
};

const lastWindowBlocks = (url: string) =>
  navigationBlocks(BrowserWindow.mock.results.at(-1).value.webContents, url);

const SWAP_OWNER_PARAMS = {
  safeAddress: '0x1',
  oldOwnerAddress: '0x2',
  newOwnerAddress: '0x3',
  backupOwnerAddress: '0x4',
  chainId: 100,
};

const openFromLastWindow = (url: string) => {
  const { webContents } = BrowserWindow.mock.results.at(-1).value;
  return webContents.setWindowOpenHandler.mock.calls[0][0]({ url });
};

const openChildOfLastWindow = () => {
  const { webContents } = BrowserWindow.mock.results.at(-1).value;
  const [, onCreate] = webContents.on.mock.calls.find(
    ([name]: [string]) => name === 'did-create-window',
  );
  const child = {
    webContents: { on: jest.fn(), setWindowOpenHandler: jest.fn() },
  };
  onCreate(child);
  return child.webContents;
};

const expectGuardedChildPopup = (partition: string) => {
  const child = openChildOfLastWindow();
  expect(navigationBlocks(child, 'http://other.example/')).toEqual([
    true,
    true,
  ]);
  expect(navigationBlocks(child, 'https://idp.example/')).toEqual([
    false,
    false,
  ]);
  expect(
    child.setWindowOpenHandler.mock.calls[0][0]({
      url: 'https://accounts.example/oauth',
    }).overrideBrowserWindowOptions.webPreferences.partition,
  ).toBe(partition);
};

describe('popup partitions', () => {
  beforeEach(() => {
    BrowserWindow.mockClear();
    shell.openExternal.mockClear();
  });

  it('web3auth window uses its own partition', () => {
    const { handleWeb3AuthWindowShow } = jest.requireActual<typeof Web3Auth>(
      `${WINDOWS}/web3auth`,
    );
    handleWeb3AuthWindowShow('http://localhost:3000');
    expect(partitionOfLastWindow()).toBe('web3auth');
    expect(lastWindowBlocks('http://localhost:3001/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);

    const popup = openFromLastWindow('https://accounts.example/oauth');
    expect(popup.action).toBe('allow');
    expect(popup.overrideBrowserWindowOptions.webPreferences).toEqual(
      expect.objectContaining({ partition: 'web3auth', sandbox: true }),
    );
    expect(popup.overrideBrowserWindowOptions.webPreferences.preload).toBe(
      undefined,
    );

    expectGuardedChildPopup('web3auth');
  });

  it('web3auth swap-owner window uses its own partition', () => {
    const { handleWeb3AuthSwapOwnerWindowShow } = jest.requireActual<
      typeof SwapOwner
    >(`${WINDOWS}/web3authSwapOwner`);
    handleWeb3AuthSwapOwnerWindowShow(
      'http://localhost:3000',
      SWAP_OWNER_PARAMS,
    );
    expect(partitionOfLastWindow()).toBe('web3auth-swap-owner');
    expect(
      openFromLastWindow('https://accounts.example/oauth')
        .overrideBrowserWindowOptions.webPreferences,
    ).toEqual(expect.objectContaining({ partition: 'web3auth-swap-owner' }));
    expect(lastWindowBlocks('https://other.example/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);

    expectGuardedChildPopup('web3auth-swap-owner');
  });

  it('terms partition', () => {
    const { handleTermsAndConditionsWindowShow } = jest.requireActual<
      typeof Terms
    >(`${WINDOWS}/termsAndConditions`);
    handleTermsAndConditionsWindowShow(undefined);
    expect(partitionOfLastWindow()).toBe('terms');

    expect(openFromLastWindow('file:///etc/passwd')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(openFromLastWindow('https://olas.network/faq')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).toHaveBeenCalledWith('https://olas.network/faq');
    expect(lastWindowBlocks('https://example.com/')).toEqual([true, true]);
    expect(lastWindowBlocks('https://olas.network/pearl-terms')).toEqual([
      false,
      false,
    ]);
  });
});

describe('on-ramp window', () => {
  const BASE_URL = 'http://localhost:3017';
  const SIZE = { width: 1280, height: 700 };
  const WALLET = '0x5B38Da6a701c568545dCfcB03FcB875f56beddC4';

  const setUp = () => {
    const handlers: Record<string, (...args: unknown[]) => unknown> = {};
    const ipcMain = {
      handle: jest.fn((channel: string, handler: () => unknown) => {
        handlers[channel] = handler;
      }),
    };
    const { registerOnRampIpc } = jest.requireActual<typeof OnRamp>(
      `${WINDOWS}/onRamp`,
    );
    registerOnRampIpc(ipcMain as never, {
      getBaseUrl: () => BASE_URL,
      getSize: () => SIZE,
    });
    return handlers;
  };

  /** Runs the preload's onRampWindow.show and returns the args it invokes main with. */
  const invokeFromPreload = (...args: unknown[]) => {
    const invoke = jest.fn();
    const onRamp = loadPreload(invoke).onRampWindow as Record<
      string,
      (...showArgs: unknown[]) => void
    >;
    onRamp.show(...args);
    return invoke.mock.calls[0];
  };

  beforeEach(() => {
    // The on-ramp module keeps its open window: close the last test's.
    BrowserWindow.mock.results.forEach(
      ({ value }: { value: { destroy: () => void } }) => value.destroy(),
    );
    BrowserWindow.mockClear();
    shell.openExternal.mockClear();
  });

  it('opens /onramp with the inputs from the preload, in the onramp partition', async () => {
    const handlers = setUp();
    const [channel, ...args] = invokeFromPreload(100, 'Gnosis', 'XDAI', WALLET);

    await handlers[channel]({}, ...args);

    expect(partitionOfLastWindow()).toBe('onramp');
    const options = BrowserWindow.mock.calls.at(-1)[0];
    expect(options.width).toBe(SIZE.width);
    expect(options.height).toBe(SIZE.height);
    const { loadURL } = BrowserWindow.mock.results.at(-1).value;
    const url = new URL(loadURL.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(`${BASE_URL}/onramp`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      amount: '100',
      networkName: 'Gnosis',
      cryptoCurrencyCode: 'XDAI',
      walletAddress: WALLET,
    });
  });

  it('logs the page it opens without the wallet address or payment inputs', async () => {
    const { logger } = jest.requireMock('../../../electron/logger');
    logger.electron.mockClear();
    const handlers = setUp();
    await handlers['onramp-window-show']({}, 100, 'Gnosis', 'XDAI', WALLET);

    const logged = logger.electron.mock.calls.flat().join('\n');
    expect(logged).toContain(`${BASE_URL}/onramp`);
    for (const input of [WALLET, 'amount', 'Gnosis', 'XDAI']) {
      expect(logged).not.toContain(input);
    }
  });

  it("is guarded to Pearl's origin and opens links through the scheme filter", async () => {
    const handlers = setUp();
    await handlers['onramp-window-show']({}, 100, 'Gnosis', 'XDAI', WALLET);

    expect(lastWindowBlocks('https://other.example/')).toEqual([true, true]);
    expect(lastWindowBlocks(`${BASE_URL}/onramp`)).toEqual([false, false]);
    expect(openFromLastWindow('file:///etc/hosts')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(openFromLastWindow('https://other.example/help')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).toHaveBeenCalledWith(
      'https://other.example/help',
    );
  });

  it('shows the open window instead of opening a second one', async () => {
    const handlers = setUp();
    await handlers['onramp-window-show']({}, 100, 'Gnosis', 'XDAI', WALLET);
    const existing = BrowserWindow.mock.results.at(-1).value;

    await handlers['onramp-window-show']({}, 100, 'Gnosis', 'XDAI', WALLET);

    expect(BrowserWindow).toHaveBeenCalledTimes(1);
    expect(existing.show).toHaveBeenCalledTimes(2);
  });

  describe('IPC broadcasts', () => {
    const setUpWindows = () => {
      const windows = [1, 2].map((id) => ({
        id,
        webContents: { send: jest.fn() },
      }));
      BrowserWindow.getAllWindows.mockReturnValue(windows);
      const sent = () =>
        windows.map((win) => win.webContents.send.mock.calls.flat());
      return { handlers: setUp(), sent };
    };

    afterEach(() => BrowserWindow.getAllWindows.mockReturnValue([]));

    it('closing destroys the on-ramp window and tells every window', async () => {
      const { handlers, sent } = setUpWindows();
      await handlers['onramp-window-show']({}, 1, 'Gnosis', 'XDAI', '0x1');
      const onRamp = BrowserWindow.mock.results.at(-1).value;

      await handlers['onramp-window-close']();

      expect(onRamp.isDestroyed()).toBe(true);
      expect(sent()).toEqual([
        ['onramp-window-did-close'],
        ['onramp-window-did-close'],
      ]);
    });

    it('closing with no on-ramp window tells nobody', async () => {
      const { handlers, sent } = setUpWindows();
      await handlers['onramp-window-close']();
      expect(sent()).toEqual([[], []]);
    });

    it.each(['onramp-transaction-success', 'onramp-transaction-failure'])(
      '%s goes to every window on its own channel',
      async (channel) => {
        const { handlers, sent } = setUpWindows();
        await handlers[channel]();
        expect(sent()).toEqual([[channel], [channel]]);
      },
    );
  });
});

describe('web3auth swap-owner close', () => {
  afterEach(() => BrowserWindow.getAllWindows.mockReturnValue([]));

  it('destroys the window and tells every window', () => {
    const {
      handleWeb3AuthSwapOwnerWindowShow,
      handleWeb3AuthWindowSwapOwnerClose,
    } = jest.requireActual<typeof SwapOwner>(`${WINDOWS}/web3authSwapOwner`);
    // An earlier test's swap-owner window may still be open: close it first.
    handleWeb3AuthWindowSwapOwnerClose();
    const win = { id: 1, webContents: { send: jest.fn() } };
    BrowserWindow.getAllWindows.mockReturnValue([win]);
    handleWeb3AuthSwapOwnerWindowShow(
      'http://localhost:3000',
      SWAP_OWNER_PARAMS,
    );

    const swapOwnerWindow = BrowserWindow.mock.results.at(-1).value;

    handleWeb3AuthWindowSwapOwnerClose();

    expect(swapOwnerWindow.isDestroyed()).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledWith(
      'web3auth-swap-owner-window-closed',
    );
  });
  it('logs the page it opens and reloads without the owner addresses', async () => {
    const {
      handleWeb3AuthSwapOwnerWindowShow,
      handleWeb3AuthWindowSwapOwnerClose,
    } = jest.requireActual<typeof SwapOwner>(`${WINDOWS}/web3authSwapOwner`);
    const { logger } = jest.requireMock('../../../electron/logger');
    handleWeb3AuthWindowSwapOwnerClose();
    logger.electron.mockClear();

    handleWeb3AuthSwapOwnerWindowShow(
      'http://localhost:3000',
      SWAP_OWNER_PARAMS,
    );
    await new Promise(process.nextTick);
    handleWeb3AuthSwapOwnerWindowShow(
      'http://localhost:3000',
      SWAP_OWNER_PARAMS,
    );
    handleWeb3AuthWindowSwapOwnerClose();

    const logged = logger.electron.mock.calls.flat().join('\n');
    expect(logged).toContain(
      'Open Web3Auth Swap Owner window: http://localhost:3000/web3auth-swap-owner',
    );
    expect(logged).toContain(
      'Reloading Web3Auth Swap Owner URL: http://localhost:3000/web3auth-swap-owner',
    );
    expect(logged).not.toContain('?');
    for (const value of Object.values(SWAP_OWNER_PARAMS)) {
      expect(logged).not.toContain(`=${value}`);
    }
  });
});

describe('splash window', () => {
  const { SPLASH_PAGE_URL, createSplashWindow } = jest.requireActual<
    typeof Splash
  >(`${WINDOWS}/splashWindow`);

  const ELECTRON_DIR = path.resolve(__dirname, '../../../electron');

  it('loads its own file page and may navigate nowhere else', () => {
    const splash = createSplashWindow({
      width: 800,
      height: 600,
      icon: {} as never,
    });
    const pagePath = path.join(ELECTRON_DIR, 'resources', 'app-loading.html');
    expect(SPLASH_PAGE_URL).toBe(pathToFileURL(pagePath).href);
    expect(fs.existsSync(pagePath)).toBe(true);
    expect(splash.loadURL).toHaveBeenCalledWith(SPLASH_PAGE_URL);

    const { webPreferences } = BrowserWindow.mock.calls.at(-1)[0];
    expect(webPreferences).toEqual({
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(ELECTRON_DIR, 'preload-splash.js'),
    });
    expect(fs.existsSync(webPreferences.preload)).toBe(true);

    expect(openFromLastWindow('https://other.example/').action).toBe('deny');
    expect(shell.openExternal).toHaveBeenCalledWith('https://other.example/');
    expect(lastWindowBlocks(SPLASH_PAGE_URL)).toEqual([false, false]);
    expect(lastWindowBlocks('https://other.example/')).toEqual([true, true]);
    expect(lastWindowBlocks('file:///etc/passwd')).toEqual([true, true]);
  });

  it('logs when its page fails to load', async () => {
    const { logger } = jest.requireMock('../../../electron/logger');
    const loadURL = jest.fn().mockRejectedValue(new Error('load failed'));
    const createWindow = BrowserWindow.getMockImplementation();
    BrowserWindow.mockImplementationOnce((options: unknown) => ({
      ...createWindow(options),
      loadURL,
    }));

    createSplashWindow({ width: 800, height: 600, icon: {} as never });
    await new Promise(process.nextTick);

    expect(loadURL).toHaveBeenCalledWith(SPLASH_PAGE_URL);
    expect(logger.electron).toHaveBeenCalledWith(
      'splashWindow failed to load its page: Error: load failed',
    );
  });
});

describe('main window', () => {
  const PEARL = 'http://localhost:3017';
  const MIDDLEWARE = 'https://localhost:8765';

  const setUp = () => {
    const onBeforeSendHeaders = jest.fn();
    const mainWindow = {
      destroyed: false,
      isDestroyed: () => mainWindow.destroyed,
      webContents: {
        id: 7,
        on: jest.fn(),
        setWindowOpenHandler: jest.fn(),
        session: { webRequest: { onBeforeSendHeaders } },
      },
    };
    const { secureMainWindow } = jest.requireActual<typeof MainWindow>(
      `${WINDOWS}/mainWindow`,
    );
    secureMainWindow(mainWindow as never, {
      pearlOrigin: PEARL,
      middlewareOrigin: MIDDLEWARE,
      token: 'tok',
    });
    const blocks = (url: string) =>
      navigationBlocks(mainWindow.webContents, url);
    const open = (url: string) =>
      mainWindow.webContents.setWindowOpenHandler.mock.calls[0][0]({ url });
    return { onBeforeSendHeaders, blocks, open, mainWindow };
  };

  beforeEach(() => shell.openExternal.mockClear());

  it("adds the token header on its session for the middleware's origin", () => {
    const { onBeforeSendHeaders } = setUp();
    expect(onBeforeSendHeaders).toHaveBeenCalledWith(
      { urls: [`${MIDDLEWARE}/*`] },
      expect.any(Function),
    );

    const listener = onBeforeSendHeaders.mock.calls[0][1];
    const callback = jest.fn();
    listener(
      {
        url: `${MIDDLEWARE}/api`,
        webContentsId: 7,
        frame: { url: `${PEARL}/`, parent: null },
        requestHeaders: {},
      },
      callback,
    );
    expect(callback).toHaveBeenCalledWith({
      requestHeaders: { Authorization: 'Bearer tok' },
    });
  });

  it('adds no token once the main window is destroyed', () => {
    const { onBeforeSendHeaders, mainWindow } = setUp();
    mainWindow.destroyed = true;
    const callback = jest.fn();

    onBeforeSendHeaders.mock.calls[0][1](
      {
        url: `${MIDDLEWARE}/api`,
        webContentsId: 7,
        frame: { url: `${PEARL}/`, parent: null },
        requestHeaders: {},
      },
      callback,
    );

    expect(callback).toHaveBeenCalledWith({ requestHeaders: {} });
  });

  it("is guarded to Pearl's origin", () => {
    const { blocks } = setUp();
    expect(blocks('http://localhost:3018/')).toEqual([true, true]);
    expect(blocks(`${PEARL}/x`)).toEqual([false, false]);
  });

  it('opens every popup through the scheme filter, never in-app', () => {
    const { open } = setUp();
    expect(open('https://other.example/docs')).toEqual({ action: 'deny' });
    expect(shell.openExternal).toHaveBeenCalledWith(
      'https://other.example/docs',
    );
    expect(open('file:///etc/hosts')).toEqual({ action: 'deny' });
    expect(shell.openExternal).toHaveBeenCalledTimes(1);
  });
});

describe('opening and closing the main window', () => {
  const { chooseActiveWindow, hideOrQuit, showWindow } = jest.requireActual<
    typeof MainWindow
  >(`${WINDOWS}/mainWindow`);
  const makeWindow = ({ isMinimized = false, isDestroyed = false } = {}) => ({
    isMinimized: () => isMinimized,
    isDestroyed: () => isDestroyed,
    hide: jest.fn(),
    restore: jest.fn(),
    show: jest.fn(),
  });

  it.each([
    ['shows a hidden window', {}, { shown: 1, restored: 0 }],
    [
      'restores a minimized window',
      { isMinimized: true },
      { shown: 0, restored: 1 },
    ],
    [
      'does not touch a window that is gone',
      { isDestroyed: true },
      { shown: 0, restored: 0 },
    ],
  ])('%s when Pearl is opened again', (_, options, { shown, restored }) => {
    const window = makeWindow(options);
    showWindow(window as never);
    expect(window.show).toHaveBeenCalledTimes(shown);
    expect(window.restore).toHaveBeenCalledTimes(restored);
  });

  it('shows the loading window when Pearl is opened again after a failed start', () => {
    const splashWindow = makeWindow();
    showWindow(chooseActiveWindow(splashWindow as never, null));
    expect(splashWindow.show).toHaveBeenCalledTimes(1);
  });

  it('shows the loading window while the main window is still loading', () => {
    const splashWindow = makeWindow();
    const mainWindow = makeWindow();
    showWindow(chooseActiveWindow(splashWindow as never, mainWindow as never));
    expect(splashWindow.show).toHaveBeenCalledTimes(1);
    expect(mainWindow.show).not.toHaveBeenCalled();
  });

  it('shows the main window once the loading window is gone', () => {
    const mainWindow = makeWindow();
    showWindow(chooseActiveWindow(null, mainWindow as never));
    expect(mainWindow.show).toHaveBeenCalledTimes(1);
  });

  it('does nothing when there is no window', () => {
    expect(() => showWindow(null)).not.toThrow();
  });

  it.each([
    ['hides the main window when a tray icon is there', true],
    ['quits when there is no tray icon to quit from', false],
  ])('%s', (_, hasTray) => {
    const window = makeWindow();
    const quit = jest.fn();
    hideOrQuit(window as never, { hasTray, quit });
    expect(window.hide).toHaveBeenCalledTimes(hasTray ? 1 : 0);
    expect(quit).toHaveBeenCalledTimes(hasTray ? 0 : 1);
  });
});
