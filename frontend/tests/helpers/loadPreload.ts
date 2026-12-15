/** Loads electron/preload.js with `ipcRenderer.invoke` as given, and returns the `electronAPI` it exposes. */
export const loadPreload = (invoke: jest.Mock) => {
  const exposed: Record<string, Record<string, unknown>> = {};
  jest.isolateModules(() => {
    jest.doMock(
      'electron/renderer',
      () => ({
        contextBridge: {
          exposeInMainWorld: (key: string, api: Record<string, unknown>) => {
            exposed[key] = api;
          },
        },
        ipcRenderer: { invoke, send: jest.fn(), on: jest.fn() },
      }),
      { virtual: true },
    );
    jest.requireActual('../../../electron/preload');
  });
  return exposed.electronAPI;
};
