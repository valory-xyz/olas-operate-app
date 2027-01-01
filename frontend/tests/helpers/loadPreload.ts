type Api = Record<string, unknown>;

/** Runs a preload with `electron` as it requires it, and returns what it exposes. */
const loadExposed = (
  electronModule: string,
  ipcRenderer: object,
  requirePreload: () => unknown,
) => {
  const exposed: Record<string, Api> = {};
  jest.isolateModules(() => {
    jest.doMock(
      electronModule,
      () => ({
        contextBridge: {
          exposeInMainWorld: (key: string, api: Api) => {
            exposed[key] = api;
          },
        },
        ipcRenderer,
      }),
      { virtual: true },
    );
    requirePreload();
  });
  return exposed;
};

export const loadPreload = (invoke: jest.Mock) =>
  loadExposed(
    'electron/renderer',
    { invoke, send: jest.fn(), on: jest.fn() },
    () => jest.requireActual('../../../electron/preload'),
  ).electronAPI;

export const loadSplashPreload = (ipcRenderer: object) =>
  loadExposed('electron', ipcRenderer, () =>
    jest.requireActual('../../../electron/preload-splash'),
  ).splashApi;
