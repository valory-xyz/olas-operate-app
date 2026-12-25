import type * as StoreModule from '../../../electron/store';

type Schema = Record<string, { type: string; default?: unknown }>;

const mockSavedFile: { current: Record<string, unknown> } = { current: {} };
let mockSchema: Schema = {};

// electron-store is not installed for the frontend; this keeps its defaults behaviour.
jest.mock(
  'electron-store',
  () =>
    class {
      constructor({ schema }: { schema: Schema }) {
        mockSchema = schema;
      }
      get(key: string) {
        return mockSavedFile.current[key] ?? mockSchema[key]?.default;
      }
      set(key: string, value: unknown) {
        mockSavedFile.current[key] = value;
      }
      clear() {
        mockSavedFile.current = {};
      }
    },
  { virtual: true },
);

const { setupStoreIpc } = jest.requireActual<typeof StoreModule>(
  '../../../electron/store',
);

const FIRST_OPENED_AT = '2026-01-01T00:00:00.000Z';

const startPearl = (savedFile: Record<string, unknown>) => {
  mockSavedFile.current = { firstAppOpenedAt: FIRST_OPENED_AT, ...savedFile };
  const handlers: Record<string, (...args: unknown[]) => unknown> = {};
  const ipcMain = {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers[channel] = handler;
    },
  };
  setupStoreIpc(ipcMain as unknown as Parameters<typeof setupStoreIpc>[0]);
  return (channel: string, ...args: unknown[]) =>
    handlers[channel]({}, ...args);
};

describe('lastSupportEmail in the Electron store', () => {
  it('reads as empty after an update from a version without it, keeping other values', () => {
    const invoke = startPearl({ knownVersion: '1.15.13' });
    expect(invoke('store-get', 'lastSupportEmail')).toBe('');
    expect(invoke('store-get', 'knownVersion')).toBe('1.15.13');
  });

  it('accepts any text, so an odd address cannot make the store unavailable', () => {
    startPearl({});
    expect(mockSchema.lastSupportEmail).toEqual({
      type: 'string',
      default: '',
    });
  });

  it('is removed by store-clear, which keeps firstAppOpenedAt', () => {
    const invoke = startPearl({ lastSupportEmail: 'saved@example.com' });
    expect(invoke('store-get', 'lastSupportEmail')).toBe('saved@example.com');

    invoke('store-clear');
    expect(invoke('store-get', 'lastSupportEmail')).toBe('');
    expect(invoke('store-get', 'firstAppOpenedAt')).toBe(FIRST_OPENED_AT);
  });
});
