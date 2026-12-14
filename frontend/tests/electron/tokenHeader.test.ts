import type * as TokenHeader from '../../../electron/utils/tokenHeader';

const { installTokenHeader } = jest.requireActual<typeof TokenHeader>(
  '../../../electron/utils/tokenHeader',
);

const MIDDLEWARE = 'https://localhost:8765';
const MAIN_ID = 1;
const TOKEN = 'test-token-value';

type Listener = (
  details: { url: string; webContentsId?: number; requestHeaders: object },
  callback: (response: { requestHeaders: Record<string, string> }) => void,
) => void;

const setup = () => {
  let listener: Listener | undefined;
  const onBeforeSendHeaders = jest.fn(
    (_filter: { urls: string[] }, fn: Listener) => {
      listener = fn;
    },
  );
  installTokenHeader({ webRequest: { onBeforeSendHeaders } } as never, {
    middlewareOrigin: MIDDLEWARE,
    token: TOKEN,
    getMainWebContentsId: () => MAIN_ID,
  });
  const send = (url: string, webContentsId?: number) => {
    const callback = jest.fn();
    listener?.(
      { url, webContentsId, requestHeaders: { Accept: '*/*' } },
      callback,
    );
    return callback.mock.calls[0][0].requestHeaders;
  };
  return { onBeforeSendHeaders, send };
};

describe('installTokenHeader', () => {
  it('filters to the middleware origin only', () => {
    const { onBeforeSendHeaders } = setup();
    expect(onBeforeSendHeaders.mock.calls[0][0]).toEqual({
      urls: [`${MIDDLEWARE}/*`],
    });
  });

  it('main webContents gets header', () => {
    const { send } = setup();
    expect(send(`${MIDDLEWARE}/api/account`, MAIN_ID)).toEqual({
      Accept: '*/*',
      Authorization: `Bearer ${TOKEN}`,
    });
  });

  it.each([
    ['another webContents (popup or agent UI)', `${MIDDLEWARE}/api`, 2],
    ['no webContents', `${MIDDLEWARE}/api`, undefined],
    [
      'another origin on the main webContents',
      'https://localhost:9999/api',
      MAIN_ID,
    ],
    [
      'plain http on the main webContents',
      'http://localhost:8765/api',
      MAIN_ID,
    ],
  ])('%s gets none', (_case, url, webContentsId) => {
    const { send } = setup();
    expect(send(url, webContentsId)).toEqual({ Accept: '*/*' });
  });
});
