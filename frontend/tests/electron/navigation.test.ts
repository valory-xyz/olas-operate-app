import type * as Navigation from '../../../electron/utils/navigation';

const { isAllowedExternalUrl, openExternalSafely, guardNavigation } =
  jest.requireActual<typeof Navigation>('../../../electron/utils/navigation');

const logger = { electron: jest.fn() };

describe('externalLinks', () => {
  it.each([
    'https://x.com/intent/post?text=hi',
    'http://example.com',
    'mailto:support@example.com',
  ])('opens %s in the default browser', (url) => {
    const shell = { openExternal: jest.fn() };
    openExternalSafely(shell as never, logger, url);
    expect(shell.openExternal).toHaveBeenCalledWith(url);
  });

  it.each([
    'file:///etc/passwd',
    'javascript:alert(1)',
    'smb://host/share',
    'ms-settings:privacy',
    'not a url',
  ])('drops and logs %s', (url) => {
    const shell = { openExternal: jest.fn() };
    openExternalSafely(shell as never, logger, url);
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(expect.stringContaining(url));
    expect(isAllowedExternalUrl(url)).toBe(false);
  });
});

describe('navigation', () => {
  const ORIGIN = 'http://localhost:3000';

  const setup = () => {
    const handlers: Record<string, (event: unknown, url: string) => void> = {};
    const webContents = {
      on: jest.fn((name: string, fn: (event: unknown, url: string) => void) => {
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
    ['will-navigate', 'https://evil.example/'],
    ['will-redirect', 'http://localhost:3001/'],
    ['will-navigate', 'file:///tmp/page.html'],
  ])('%s to %s is blocked and logged', (eventName, url) => {
    const event = { preventDefault: jest.fn() };
    setup()[eventName](event, url);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(logger.electron).toHaveBeenCalledWith(expect.stringContaining(url));
  });
});
