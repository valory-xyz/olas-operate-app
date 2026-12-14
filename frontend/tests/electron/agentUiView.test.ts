import type * as AgentUi from '../../../electron/windows/agentUi';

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
  agentPopupHandler,
  createAgentUiController,
  parseAgentUiBounds,
  registerAgentUiIpc,
} = jest.requireActual<typeof AgentUi>('../../../electron/windows/agentUi');
const { WebContentsView, shell } = jest.requireMock('electron');

const AGENT_UI = 'http://127.0.0.1:8716';
const BOUNDS = { x: 248, y: 120, width: 1040, height: 640 };

const fakeWindow = () => {
  const events: Record<string, () => void> = {};
  const window = {
    destroyed: false,
    isDestroyed: () => window.destroyed,
    on: jest.fn((name: string, listener: () => void) => {
      events[name] = listener;
    }),
    webContents: { id: 1 },
    contentView: { addChildView: jest.fn(), removeChildView: jest.fn() },
  };
  return { window, events };
};

const lastView = () => WebContentsView.mock.results.at(-1).value;

beforeEach(() => {
  WebContentsView.mockClear();
  shell.openExternal.mockClear();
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

    [undefined, 'x', { x: 1, y: 2 }, { ...BOUNDS, width: -1 }].forEach(
      (bounds) => agentUi.setBounds(bounds),
    );

    expect(WebContentsView).not.toHaveBeenCalled();
  });

  it('is not created for a destroyed window', () => {
    const { window } = fakeWindow();
    window.destroyed = true;
    createAgentUiController(window as never).setBounds(BOUNDS);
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
    expect(parseAgentUiBounds(null)).toBeNull();
  });

  it('accepts an area at the window origin', () => {
    const atOrigin = { x: 0, y: 0, width: 10, height: 10 };
    expect(parseAgentUiBounds(atOrigin)).toEqual(atOrigin);
  });
});

describe('agentPopupHandler', () => {
  it('allowed popup: opens privy-login in-app, in the agent-popup partition', () => {
    const parent = {};
    const result = agentPopupHandler(parent as never)({
      url: `${AGENT_UI}/privy-login`,
    });

    expect(result.action).toBe('allow');
    expect(result.overrideBrowserWindowOptions?.parent).toBe(parent);
    expect(result.overrideBrowserWindowOptions?.webPreferences).toEqual({
      nodeIntegration: false,
      contextIsolation: true,
      partition: 'agent-popup',
    });
  });

  it('opens any other http(s) link in the default browser', () => {
    const result = agentPopupHandler({} as never)({
      url: 'https://other.example/docs',
    });
    expect(result).toEqual({ action: 'deny' });
    expect(shell.openExternal).toHaveBeenCalledWith(
      'https://other.example/docs',
    );
  });

  it('drops file: links', () => {
    const result = agentPopupHandler({} as never)({ url: 'file:///etc/hosts' });
    expect(result).toEqual({ action: 'deny' });
    expect(shell.openExternal).not.toHaveBeenCalled();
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
});
