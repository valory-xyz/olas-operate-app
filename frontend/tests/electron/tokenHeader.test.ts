import type * as TokenHeader from '../../../electron/utils/tokenHeader';

const { installTokenHeader } = jest.requireActual<typeof TokenHeader>(
  '../../../electron/utils/tokenHeader',
);

const MIDDLEWARE = 'https://localhost:8765';
const PEARL = 'http://localhost:3000';
const AGENT_UI = 'http://127.0.0.1:8716';
const MAIN_ID = 1;
const TOKEN = 'test-token-value';

type Frame = { url: string; parent: Frame | null };
type Details = {
  url: string;
  webContentsId?: number;
  frame?: Frame | null;
  requestHeaders: object;
};
type Listener = (
  details: Details,
  callback: (response: { requestHeaders: Record<string, string> }) => void,
) => void;

const pearlTopFrame: Frame = { url: `${PEARL}/`, parent: null };
const agentUiSubframe: Frame = { url: `${AGENT_UI}/`, parent: pearlTopFrame };

const setup = (
  getMainWebContentsId: () => number | undefined = () => MAIN_ID,
) => {
  let listener: Listener | undefined;
  const onBeforeSendHeaders = jest.fn(
    (_filter: { urls: string[] }, fn: Listener) => {
      listener = fn;
    },
  );
  installTokenHeader({ webRequest: { onBeforeSendHeaders } } as never, {
    middlewareOrigin: MIDDLEWARE,
    pearlOrigin: PEARL,
    token: TOKEN,
    getMainWebContentsId,
  });
  const send = (
    details: Omit<Details, 'requestHeaders'>,
    requestHeaders: object = { Accept: '*/*' },
  ) => {
    const callback = jest.fn();
    listener?.({ ...details, requestHeaders }, callback);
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

  it("main webContents gets header from Pearl's top frame", () => {
    const { send } = setup();
    expect(
      send({
        url: `${MIDDLEWARE}/api/account`,
        webContentsId: MAIN_ID,
        frame: pearlTopFrame,
      }),
    ).toEqual({ Accept: '*/*', Authorization: `Bearer ${TOKEN}` });
  });

  it.each<[string, Omit<Details, 'requestHeaders'>]>([
    [
      'the agent UI subframe inside the main window',
      {
        url: `${MIDDLEWARE}/api`,
        webContentsId: MAIN_ID,
        frame: agentUiSubframe,
      },
    ],
    [
      "a subframe on Pearl's own origin inside the main window",
      {
        url: `${MIDDLEWARE}/api`,
        webContentsId: MAIN_ID,
        frame: { url: `${PEARL}/inner`, parent: pearlTopFrame },
      },
    ],
    [
      'a top frame on another origin in the main window',
      {
        url: `${MIDDLEWARE}/api`,
        webContentsId: MAIN_ID,
        frame: { url: 'https://other.example/', parent: null },
      },
    ],
    [
      'a request with no frame',
      { url: `${MIDDLEWARE}/api`, webContentsId: MAIN_ID, frame: null },
    ],
    [
      'another webContents (a popup)',
      { url: `${MIDDLEWARE}/api`, webContentsId: 2, frame: pearlTopFrame },
    ],
    ['no webContents', { url: `${MIDDLEWARE}/api`, frame: pearlTopFrame }],
    [
      'another origin',
      {
        url: 'https://localhost:9999/api',
        webContentsId: MAIN_ID,
        frame: pearlTopFrame,
      },
    ],
  ])('%s gets none', (_case, details) => {
    const { send } = setup();
    expect(send(details)).toEqual({ Accept: '*/*' });
  });

  it('gets none while there is no main window', () => {
    const { send } = setup(() => undefined);
    expect(send({ url: `${MIDDLEWARE}/api`, frame: pearlTopFrame })).toEqual({
      Accept: '*/*',
    });
  });

  it.each(['Authorization', 'authorization', 'AUTHORIZATION'])(
    'replaces an %s header already on the request',
    (headerName) => {
      const { send } = setup();
      expect(
        send(
          {
            url: `${MIDDLEWARE}/api`,
            webContentsId: MAIN_ID,
            frame: pearlTopFrame,
          },
          { Accept: '*/*', [headerName]: 'Bearer stale' },
        ),
      ).toEqual({ Accept: '*/*', Authorization: `Bearer ${TOKEN}` });
    },
  );
});
