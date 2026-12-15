import type * as AgentUi from '../../../electron/windows/agentUi';
import { loadPreload } from '../helpers/loadPreload';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });
jest.mock(
  'electron',
  () => ({
    WebContentsView: jest.fn().mockImplementation(() => ({
      setBorderRadius: jest.fn(),
      setBounds: jest.fn(),
      setVisible: jest.fn(),
      webContents: {
        on: jest.fn(),
        setWindowOpenHandler: jest.fn(),
        loadURL: jest.fn().mockResolvedValue(undefined),
        close: jest.fn(),
        session: {
          setPermissionRequestHandler: jest.fn(),
          setPermissionCheckHandler: jest.fn(),
        },
      },
    })),
    shell: { openExternal: jest.fn().mockResolvedValue(undefined) },
  }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const {
  agentUiLinkHandler,
  createAgentUiController,
  parseAgentUiBounds,
  registerAgentUiIpc,
} = jest.requireActual<typeof AgentUi>('../../../electron/windows/agentUi');
const { WebContentsView, shell } = jest.requireMock('electron');
const { logger } = jest.requireMock('../../../electron/logger');

const AGENT_UI = 'http://127.0.0.1:8716';
const BOUNDS = { x: 248, y: 120, width: 1040, height: 640 };

const fakeWindow = (zoomFactor = 1) => {
  const events: Record<string, () => void> = {};
  const window = {
    destroyed: false,
    isDestroyed: () => window.destroyed,
    on: jest.fn((name: string, listener: () => void) => {
      events[name] = listener;
    }),
    webContents: {
      id: 1,
      // As Electron, a destroyed window's webContents throws.
      getZoomFactor: () => {
        if (window.destroyed) throw new Error('Object has been destroyed');
        return zoomFactor;
      },
    },
    contentView: { addChildView: jest.fn(), removeChildView: jest.fn() },
  };
  return { window, events };
};

const lastView = () => WebContentsView.mock.results.at(-1).value;

beforeEach(() => {
  WebContentsView.mockClear();
  shell.openExternal.mockClear();
  logger.electron.mockClear();
});

describe('agent UI permissions', () => {
  it('denies every permission request and check in its session', () => {
    const { window } = fakeWindow();
    createAgentUiController(window as never).setBounds(BOUNDS);
    const { session } = lastView().webContents;

    const callback = jest.fn();
    session.setPermissionRequestHandler.mock.calls[0][0]({}, 'media', callback);
    expect(callback).toHaveBeenCalledWith(false);
    expect(session.setPermissionCheckHandler.mock.calls[0][0]()).toBe(false);
  });
});

describe('agent UI zoom', () => {
  it("places the view in window DIPs at the main page's zoom", () => {
    const { window } = fakeWindow(1.25);
    createAgentUiController(window as never).setBounds({
      x: 100.4,
      y: 80,
      width: 400,
      height: 300,
    });
    // Rounded after scaling: 100.4 * 1.25 = 125.5 -> 126 (rounding first gives 125).
    expect(lastView().setBounds).toHaveBeenLastCalledWith({
      x: 126,
      y: 100,
      width: 500,
      height: 375,
    });
  });
});

describe('agent UI view', () => {
  it('is created on the first bounds, in the persist:agent-ui partition', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    expect(WebContentsView).not.toHaveBeenCalled();

    agentUi.setBounds(BOUNDS);

    expect(WebContentsView).toHaveBeenCalledWith({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        partition: 'persist:agent-ui',
      },
    });
    const view = lastView();
    expect(window.contentView.addChildView).toHaveBeenCalledWith(view);
    expect(view.webContents.loadURL).toHaveBeenCalledWith(AGENT_UI);
    expect(view.setBorderRadius).toHaveBeenCalledWith(8);
    expect(view.setBounds).toHaveBeenLastCalledWith(BOUNDS);
    expect(view.setVisible).toHaveBeenLastCalledWith(true);
  });

  it('updates the same view on later bounds, rounded to whole pixels', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    agentUi.setBounds({ x: 248.4, y: 96.6, width: 900.2, height: 600 });

    expect(WebContentsView).toHaveBeenCalledTimes(1);
    expect(lastView().setBounds).toHaveBeenLastCalledWith({
      x: 248,
      y: 97,
      width: 900,
      height: 600,
    });
  });

  it('hides on null and shows again without reloading', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    agentUi.setBounds(null);
    expect(lastView().setVisible).toHaveBeenLastCalledWith(false);

    agentUi.setBounds(BOUNDS);

    expect(lastView().setVisible).toHaveBeenLastCalledWith(true);
    expect(lastView().webContents.loadURL).toHaveBeenCalledTimes(1);
  });

  it('is closed when the Profile area unmounts, and created afresh on the next visit', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    const first = lastView();

    agentUi.close();

    expect(window.contentView.removeChildView).toHaveBeenCalledWith(first);
    expect(first.webContents.close).toHaveBeenCalled();

    agentUi.setBounds(BOUNDS);
    expect(WebContentsView).toHaveBeenCalledTimes(2);
  });

  it('ignores bounds that are not a rectangle', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);

    [
      undefined,
      'x',
      { x: 1, y: 2 },
      { ...BOUNDS, width: -1 },
      { ...BOUNDS, width: Infinity },
      { ...BOUNDS, x: NaN },
      { ...BOUNDS, x: '10' },
    ].forEach((bounds) => agentUi.setBounds(bounds));

    expect(WebContentsView).not.toHaveBeenCalled();
  });

  it('hides nothing and creates nothing on null before any bounds', () => {
    const { window } = fakeWindow();
    expect(() =>
      createAgentUiController(window as never).setBounds(null),
    ).not.toThrow();
    expect(WebContentsView).not.toHaveBeenCalled();
  });

  const crash = (view: ReturnType<typeof lastView>) =>
    Object.fromEntries(view.webContents.on.mock.calls)['render-process-gone'](
      {},
      { reason: 'oom', exitCode: 9 },
    );

  it('logs a crashed renderer and rebuilds the view at the bounds it was shown at', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    const crashed = lastView();

    crash(crashed);

    expect(logger.electron).toHaveBeenCalledWith(
      'Agent UI renderer gone (oom, exit code 9)',
    );
    expect(window.contentView.removeChildView).toHaveBeenCalledWith(crashed);
    expect(crashed.webContents.close).toHaveBeenCalled();
    expect(WebContentsView).toHaveBeenCalledTimes(2);
    const rebuilt = lastView();
    expect(rebuilt.webContents.loadURL).toHaveBeenCalledWith(AGENT_UI);
    expect(rebuilt.setBounds).toHaveBeenLastCalledWith(BOUNDS);
    expect(rebuilt.setVisible).toHaveBeenLastCalledWith(true);
  });

  it('stops rebuilding after three crashes in a minute, and rebuilds again after it', () => {
    const { window } = fakeWindow();
    let at = 0;
    const agentUi = createAgentUiController(window as never, {
      url: AGENT_UI,
      now: () => at,
    });
    agentUi.setBounds(BOUNDS);

    [1, 2, 3].forEach(() => crash(lastView()));
    expect(WebContentsView).toHaveBeenCalledTimes(4);
    crash(lastView());
    expect(WebContentsView).toHaveBeenCalledTimes(4);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('not rebuilding'),
    );

    agentUi.setBounds({ ...BOUNDS, width: 900 });
    at = 60_000;
    crash(lastView());
    expect(WebContentsView).toHaveBeenCalledTimes(6);
  });

  it('does not rebuild a view that crashed while hidden, and builds it on the next bounds', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    agentUi.setBounds(null);

    crash(lastView());
    expect(WebContentsView).toHaveBeenCalledTimes(1);

    agentUi.setBounds(BOUNDS);
    expect(WebContentsView).toHaveBeenCalledTimes(2);
  });

  it('ignores a crash report from a view it already closed', () => {
    const { window } = fakeWindow();
    const agentUi = createAgentUiController(window as never);
    agentUi.setBounds(BOUNDS);
    const closed = lastView();
    agentUi.close();
    agentUi.setBounds(BOUNDS);

    crash(closed);

    expect(WebContentsView).toHaveBeenCalledTimes(2);
    expect(lastView().webContents.close).not.toHaveBeenCalled();
  });

  it('is not created for a destroyed window, and never touches it', () => {
    const { window } = fakeWindow();
    window.destroyed = true;
    const agentUi = createAgentUiController(window as never);
    expect(() => agentUi.setBounds(BOUNDS)).not.toThrow();
    expect(() => agentUi.setBounds(null)).not.toThrow();
    expect(WebContentsView).not.toHaveBeenCalled();
  });

  it('keeps navigation on the agent UI origin', () => {
    const { window } = fakeWindow();
    createAgentUiController(window as never).setBounds(BOUNDS);
    const handlers = Object.fromEntries(lastView().webContents.on.mock.calls);

    const blocked = (url: string) => {
      const event = { url, isMainFrame: true, preventDefault: jest.fn() };
      handlers['will-navigate'](event);
      return event.preventDefault.mock.calls.length > 0;
    };

    expect(blocked(`${AGENT_UI}/settings`)).toBe(false);
    expect(blocked('https://other.example/')).toBe(true);
  });
});

describe('parseAgentUiBounds', () => {
  it('passes null through to hide the view', () => {
    expect(parseAgentUiBounds(null, 1)).toBeNull();
  });

  it('accepts an area at the window origin', () => {
    const atOrigin = { x: 0, y: 0, width: 10, height: 10 };
    expect(parseAgentUiBounds(atOrigin, 1)).toEqual(atOrigin);
  });
});

describe('agentUiLinkHandler', () => {
  it.each([
    `${AGENT_UI}/settings`,
    'https://other.example/docs',
    'http://other.example/docs',
  ])('opens %s in the default browser, never in-app', (url) => {
    expect(agentUiLinkHandler({ url } as never)).toEqual({ action: 'deny' });
    expect(shell.openExternal).toHaveBeenCalledWith(url);
  });

  it.each([
    'file:///etc/hosts',
    'mailto:support@other.example',
    'smb://host/share',
  ])('drops %s', (url) => {
    expect(agentUiLinkHandler({ url } as never)).toEqual({ action: 'deny' });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("is the view's window-open handler", () => {
    const { window } = fakeWindow();
    createAgentUiController(window as never).setBounds(BOUNDS);
    expect(lastView().webContents.setWindowOpenHandler).toHaveBeenCalledWith(
      agentUiLinkHandler,
    );
  });
});

describe('registerAgentUiIpc', () => {
  const setUp = () => {
    const handlers: Record<string, (...args: unknown[]) => unknown> = {};
    const ipcMain = {
      handle: jest.fn((channel: string, handler: () => unknown) => {
        handlers[channel] = handler;
      }),
    };
    const { window, events } = fakeWindow();
    const pageEvents: Record<string, (...args: unknown[]) => void> = {};
    const mainWindow = Object.assign(window, {
      webContents: {
        id: 1,
        getZoomFactor: window.webContents.getZoomFactor,
        on: jest.fn((name: string, listener: () => void) => {
          pageEvents[name] = listener;
        }),
      },
    });
    registerAgentUiIpc(ipcMain as never, mainWindow as never);
    return { handlers, window: mainWindow, events, pageEvents };
  };

  it("accepts bounds only from the main window's page", () => {
    const { handlers, window } = setUp();

    handlers['agent-ui-set-bounds']({ sender: { id: 2 } }, BOUNDS);
    expect(WebContentsView).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      "Ignoring agent-ui-set-bounds from a page other than Pearl's",
    );

    handlers['agent-ui-set-bounds']({ sender: window.webContents }, BOUNDS);
    expect(WebContentsView).toHaveBeenCalledTimes(1);
  });

  it('closes the view on agent-ui-close and when the main window closes', () => {
    const { handlers, window, events } = setUp();
    handlers['agent-ui-set-bounds']({ sender: window.webContents }, BOUNDS);

    handlers['agent-ui-close']({ sender: window.webContents });
    expect(lastView().webContents.close).toHaveBeenCalledTimes(1);

    handlers['agent-ui-set-bounds']({ sender: window.webContents }, BOUNDS);
    window.destroyed = true;
    events.closed();
    expect(lastView().webContents.close).toHaveBeenCalledTimes(1);
    expect(window.contentView.removeChildView).toHaveBeenCalledTimes(1);
  });

  it('ignores agent-ui-close from any other page', () => {
    const { handlers, window } = setUp();
    handlers['agent-ui-set-bounds']({ sender: window.webContents }, BOUNDS);

    handlers['agent-ui-close']({ sender: { id: 2 } });

    expect(lastView().webContents.close).not.toHaveBeenCalled();
  });

  it("closes the view when the main window's page reloads or crashes", () => {
    const { handlers, window, pageEvents } = setUp();
    const show = () =>
      handlers['agent-ui-set-bounds']({ sender: window.webContents }, BOUNDS);

    show();
    pageEvents['did-start-navigation']({
      isMainFrame: true,
      isSameDocument: true,
    });
    pageEvents['did-start-navigation']({
      isMainFrame: false,
      isSameDocument: false,
    });
    expect(lastView().webContents.close).not.toHaveBeenCalled();

    pageEvents['did-start-navigation']({
      isMainFrame: true,
      isSameDocument: false,
    });
    expect(lastView().webContents.close).toHaveBeenCalledTimes(1);

    show();
    pageEvents['render-process-gone']();
    expect(lastView().webContents.close).toHaveBeenCalledTimes(1);
    expect(WebContentsView).toHaveBeenCalledTimes(2);
  });

  it("carries the preload's agentUi calls to these handlers", () => {
    const { handlers, window } = setUp();
    const invoke = jest.fn((channel: string, ...args: unknown[]) =>
      handlers[channel]({ sender: window.webContents }, ...args),
    );
    const agentUi = loadPreload(invoke).agentUi as {
      setBounds: (bounds: unknown) => void;
      close: () => void;
    };

    agentUi.setBounds(BOUNDS);
    expect(lastView().setBounds).toHaveBeenLastCalledWith(BOUNDS);

    agentUi.close();
    expect(lastView().webContents.close).toHaveBeenCalledTimes(1);
  });
});

describe('agent UI link logging', () => {
  it('logs a dropped link without its query', () => {
    agentUiLinkHandler({ url: 'file:///tmp/a.html?token=secret#x' } as never);
    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain('secret');
    expect(logger.electron).toHaveBeenCalledWith(
      'Blocked opening an external URL: file:///tmp/a.html',
    );
  });
});

describe('agent UI load failures', () => {
  it('are logged without the query', () => {
    const { window } = fakeWindow();
    createAgentUiController(window as never).setBounds(BOUNDS);
    const events = Object.fromEntries(lastView().webContents.on.mock.calls);

    events['did-fail-load'](
      {},
      -105,
      'ERR_NAME_NOT_RESOLVED',
      'https://other.example/x?token=secret',
    );

    expect(logger.electron).toHaveBeenCalledWith(
      'Agent UI failed to load (-105): ERR_NAME_NOT_RESOLVED at https://other.example/x',
    );
  });
});
