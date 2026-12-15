import type * as Navigation from '../../../electron/utils/navigation';

// Root-tree dependency the frontend's install (CI's) lacks.
jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });

const {
  isAllowedExternalUrl,
  openExternalSafely,
  externalLinkHandler,
  guardNavigation,
  isolatedPopupHandler,
} = jest.requireActual<typeof Navigation>('../../../electron/utils/navigation');

const logger = { electron: jest.fn() };
const resolvingShell = () => ({
  openExternal: jest.fn().mockResolvedValue(undefined),
});

beforeEach(() => logger.electron.mockClear());

describe('externalLinks', () => {
  it.each([
    'https://other.example/share?text=hi',
    'http://example.com',
    'mailto:support@example.com',
  ])('opens %s in the default browser', (url) => {
    const shell = resolvingShell();
    openExternalSafely(shell as never, logger, url);
    expect(shell.openExternal).toHaveBeenCalledWith(url);
  });

  it.each([
    ['file:///etc/passwd', 'file:///etc/passwd'],
    ['javascript:alert(1)', 'javascript:alert(1)'],
    ['smb://host/share', 'smb://host/share'],
    ['ms-settings:privacy', 'ms-settings:privacy'],
    ['not a url', '<unparseable URL>'],
  ])('drops and logs %s', (url, logged) => {
    const shell = resolvingShell();
    openExternalSafely(shell as never, logger, url);
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(
      `Blocked opening an external URL: ${logged}`,
    );
    expect(isAllowedExternalUrl(url)).toBe(false);
  });

  it('logs when the OS cannot open an allowed URL', async () => {
    const shell = {
      openExternal: jest.fn().mockRejectedValue(new Error('no handler')),
    };
    openExternalSafely(shell as never, logger, 'mailto:a@b.example');
    await new Promise(process.nextTick);
    expect(logger.electron).toHaveBeenCalledWith(
      expect.stringContaining('Failed to open external URL mailto:a@b.example'),
    );
  });
});

describe('navigation', () => {
  const ORIGIN = 'http://localhost:3000';
  type Handler = (event: object, ...legacyArgs: unknown[]) => void;

  const setup = () => {
    const handlers: Record<string, Handler> = {};
    const webContents = {
      on: jest.fn((name: string, fn: Handler) => {
        handlers[name] = fn;
      }),
    };
    guardNavigation(webContents as never, logger, ORIGIN);
    return handlers;
  };

  it.each(['will-navigate', 'will-redirect'])(
    '%s within the window origin is allowed',
    (eventName) => {
      const event = { preventDefault: jest.fn() };
      setup()[eventName](event, `${ORIGIN}/onramp?amount=1`);
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['will-navigate', 'https://other.example/'],
    ['will-redirect', 'http://localhost:3001/'],
    ['will-navigate', 'file:///tmp/page.html'],
  ])('%s to %s is blocked and logged', (eventName, url) => {
    const event = { preventDefault: jest.fn() };
    setup()[eventName](event, url);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(expect.stringContaining(url));
  });

  it('a main-frame redirect to another origin is blocked (event details)', () => {
    const event = {
      preventDefault: jest.fn(),
      url: 'https://other.example/',
      isMainFrame: true,
    };
    setup()['will-redirect'](event);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it.each([
    [
      'event details',
      { isMainFrame: false, url: 'https://bank.example/3ds' },
      [],
    ],
    ['legacy arguments', {}, ['https://bank.example/3ds', false, false]],
  ])(
    'a subframe redirect to a third-party origin is allowed (%s)',
    (_shape, details, legacyArgs) => {
      const event = { preventDefault: jest.fn(), ...details };
      setup()['will-redirect'](event, ...legacyArgs);
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );
});

describe('isolatedPopupHandler', () => {
  it('opens http(s) popups in-app without the preload, in the given partition', () => {
    const shell = resolvingShell();
    const result = isolatedPopupHandler(
      shell as never,
      logger,
      'web3auth',
    )({ url: 'https://accounts.example/oauth' });

    expect(result).toEqual({
      action: 'allow',
      overrideBrowserWindowOptions: {
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          partition: 'web3auth',
        },
      },
    });
    expect(
      'preload' in result.overrideBrowserWindowOptions!.webPreferences!,
    ).toBe(false);
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it.each([
    ['mailto:a@b.example', 1],
    ['file:///etc/passwd', 0],
  ])(
    'denies %s in-app and sends it through the scheme filter',
    (url, timesOpened) => {
      const shell = resolvingShell();
      const result = isolatedPopupHandler(
        shell as never,
        logger,
        'web3auth',
      )({ url });
      expect(result).toEqual({ action: 'deny' });
      expect(shell.openExternal).toHaveBeenCalledTimes(timesOpened);
    },
  );
});

describe('externalLinkHandler', () => {
  it('denies every popup, sending allowed schemes to the browser', () => {
    const shell = resolvingShell();
    const handler = externalLinkHandler(shell as never, logger);

    expect(handler({ url: 'https://other.example/docs' })).toEqual({
      action: 'deny',
    });
    expect(handler({ url: 'file:///etc/hosts' })).toEqual({ action: 'deny' });
    expect(shell.openExternal.mock.calls).toEqual([
      ['https://other.example/docs'],
    ]);
  });
});

describe('logged URLs', () => {
  it('a blocked navigation is logged without its query', () => {
    const webContents = { on: jest.fn() };
    guardNavigation(webContents as never, logger, 'http://localhost:3000');
    const [, blockOtherOrigins] = webContents.on.mock.calls[0];
    blockOtherOrigins({
      url: 'https://other.example/cb?code=secret#x',
      isMainFrame: true,
      preventDefault: jest.fn(),
    });
    expect(logger.electron).toHaveBeenCalledWith(
      'Blocked navigation away from http://localhost:3000: https://other.example/cb',
    );
  });

  it('a blocked or failed external open is logged without its query', async () => {
    openExternalSafely(
      resolvingShell() as never,
      logger,
      'file:///a?token=secret',
    );
    const shell = {
      openExternal: jest.fn().mockRejectedValue(new Error('no')),
    };
    openExternalSafely(
      shell as never,
      logger,
      'https://other.example/x?token=secret',
    );
    await new Promise(process.nextTick);

    expect(JSON.stringify(logger.electron.mock.calls)).not.toContain('secret');
    expect(logger.electron).toHaveBeenCalledWith(
      'Blocked opening an external URL: file:///a',
    );
  });
});

describe('isolatedPopupHandler schemes', () => {
  it('opens plain http popups in-app too', () => {
    const shell = resolvingShell();
    const result = isolatedPopupHandler(
      shell as never,
      logger,
      'web3auth',
    )({ url: 'http://accounts.example/oauth' });
    expect(result.action).toBe('allow');
    expect(shell.openExternal).not.toHaveBeenCalled();
  });
});

describe('isolatedPopupHandler partitions', () => {
  it.each(['agent-popup', '', undefined])(
    'refuses %p, which is not a popup partition',
    (partition) => {
      expect(() =>
        isolatedPopupHandler(
          resolvingShell() as never,
          logger,
          partition as never,
        ),
      ).toThrow('Not a popup partition');
    },
  );
});
