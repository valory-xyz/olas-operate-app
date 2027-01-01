import { EventEmitter } from 'events';

describe('PearlTray', () => {
  it('quits Pearl from its menu', () => {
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
