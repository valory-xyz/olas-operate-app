import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, PropsWithChildren, useContext } from 'react';

import {
  ElectronApiContext,
  ElectronApiProvider,
} from '../../context/ElectronApiProvider';
import {
  beginWrite,
  markStoreFailed,
  resetPendingStoreWrites,
  sendOnceStoreLoaded,
} from '../../context/pendingStoreWrites';
import { StoreContext, StoreProvider } from '../../context/StoreProvider';
import { StoreService } from '../../service/StoreService';
import { makeElectronApiMock } from '../helpers/factories';

// Only the HTTP layer is faked. The event bus, both providers, and the write
// queue are the real thing — the bug lives in the seam between them.
jest.mock('../../service/StoreService', () => ({
  StoreService: {
    getStore: jest.fn(),
    setStoreKey: jest.fn(),
    deleteStoreKey: jest.fn(),
  },
}));

const mockGetStore = StoreService.getStore as jest.Mock;
const mockSetStoreKey = StoreService.setStoreKey as jest.Mock;
const mockDeleteStoreKey = StoreService.deleteStoreKey as jest.Mock;

/** Stands in for the Python backend's pearl_store.json. */
const backend = {
  reachable: true,
  data: {} as Record<string, unknown>,
};

/** Stands in for electron-store — survives "restarts", unlike the renderer. */
let electronStore: Record<string, unknown> = {};

const failedToFetch = () =>
  Promise.reject(new TypeError('Failed to fetch')) as Promise<never>;

/**
 * Mount the provider tree the way _app.tsx does. Each call is a fresh renderer
 * process reading the same electron-store.
 */
const startSession = ({
  isDiskFull = () => false,
}: { isDiskFull?: () => boolean } = {}) => {
  const api = makeElectronApiMock();
  api.store.get.mockImplementation((key: string) =>
    Promise.resolve(electronStore[key]),
  );
  api.store.set.mockImplementation((key: string, value: unknown) => {
    if (isDiskFull()) return Promise.reject(new Error('disk full'));
    electronStore[key] = value;
    return Promise.resolve();
  });
  api.store.clear.mockImplementation(() => {
    electronStore = {};
    return Promise.resolve();
  });
  (window as unknown as Record<string, unknown>).electronAPI = api;

  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(
      ElectronApiProvider,
      null,
      createElement(StoreProvider, null, children),
    );

  return renderHook(
    () => ({
      electron: useContext(ElectronApiContext),
      store: useContext(StoreContext),
    }),
    { wrapper },
  );
};

/** Quit Pearl: the renderer dies, so the in-memory queue is gone. */
const quit = (session: ReturnType<typeof startSession>) => {
  session.unmount();
  resetPendingStoreWrites();
};

describe('pending store writes (ElectronApiProvider + StoreProvider)', () => {
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    resetPendingStoreWrites();

    backend.reachable = true;
    backend.data = {};
    electronStore = {
      // Migration is a no-op in these tests — it has its own suite.
      pearlStoreMigrationComplete: true,
      pearlStoreAutoRunRepaired: true,
    };

    mockGetStore.mockImplementation(() =>
      backend.reachable
        ? Promise.resolve({ ...backend.data })
        : failedToFetch(),
    );
    mockSetStoreKey.mockImplementation((key: string, value: unknown) => {
      if (!backend.reachable) return failedToFetch();
      backend.data[key] = value;
      return Promise.resolve(undefined);
    });
    mockDeleteStoreKey.mockImplementation((key: string) => {
      if (!backend.reachable) return failedToFetch();
      delete backend.data[key];
      return Promise.resolve(undefined);
    });

    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    delete (window as unknown as Record<string, unknown>).electronAPI;
  });

  /** Toggle a setting the way a hook such as useAutoRunStore would. */
  const setKey = async (
    session: ReturnType<typeof startSession>,
    key: string,
    value: unknown,
  ) => {
    await act(async () => {
      await session.result.current.electron.store?.set?.(key, value);
    });
  };

  const getQueueSaveLogLines = () => {
    const { electronAPI } = window as unknown as {
      electronAPI: ReturnType<typeof makeElectronApiMock>;
    };
    return electronAPI.logEvent.mock.calls
      .map(([line]: [string]) => line)
      .filter((line: string) => /save(d)? the write queue/i.test(line));
  };
  const failedSaveOf = (keys: string) =>
    `pearl_store: Failed to save the write queue, so the next start can lose or repeat a write of: ${keys}: disk full`;
  const SAVED_AGAIN =
    'pearl_store: Saved the write queue after an earlier failure';

  it('keeps Auto-Run off when the backend dies before the write lands', async () => {
    backend.data = { autoRun: { enabled: true } };

    const session1 = startSession();
    await waitFor(() => {
      expect(session1.result.current.store.storeState).toEqual({
        autoRun: { enabled: true },
      });
    });

    // Backend exits during shutdown, then the user disables Auto-Run.
    backend.reachable = false;
    await setKey(session1, 'autoRun', { enabled: false });

    expect(electronStore.pendingStoreWrites).toEqual([
      { key: 'autoRun', op: 'set', value: { enabled: false } },
    ]);
    expect(backend.data.autoRun).toEqual({ enabled: true }); // write never landed
    quit(session1);

    // Next launch, backend healthy.
    backend.reachable = true;
    const session2 = startSession();
    await waitFor(() => {
      expect(session2.result.current.store.storeState).toEqual({
        autoRun: { enabled: false },
      });
    });

    expect(backend.data.autoRun).toEqual({ enabled: false });
    expect(electronStore.pendingStoreWrites).toEqual([]);
    quit(session2);
  });

  it('does not let a queued write undo a later successful one', async () => {
    backend.data = { autoRun: { enabled: true } };

    const session1 = startSession();
    await waitFor(() => {
      expect(session1.result.current.store.storeState).toBeDefined();
    });

    // Backend blips: the "off" write is lost and queued.
    backend.reachable = false;
    await setKey(session1, 'autoRun', { enabled: false });

    // Backend recovers and the user turns Auto-Run back on — this one lands.
    backend.reachable = true;
    await setKey(session1, 'autoRun', { enabled: true });
    expect(backend.data.autoRun).toEqual({ enabled: true });
    quit(session1);

    const session2 = startSession();
    await waitFor(() => {
      expect(session2.result.current.store.storeState).toEqual({
        autoRun: { enabled: true },
      });
    });

    quit(session2);
  });

  it.each([
    ['the write that follows', 'autoRun', { enabled: true }],
    ['a write of another key', 'lastSelectedServiceConfigId', 'svc-1'],
  ])('removes sent entries from a full disk with %s', async (_, key, value) => {
    electronStore.pendingStoreWrites = [
      { key: 'autoRun', op: 'set', value: { enabled: false } },
    ];
    let isFull = true;
    const session1 = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session1.result.current.store.storeState).toEqual({
        autoRun: { enabled: false },
      });
    });
    expect(electronStore.pendingStoreWrites).toHaveLength(1);
    expect(getQueueSaveLogLines()).toEqual([failedSaveOf('autoRun')]);

    isFull = false;
    await setKey(session1, key, value);
    expect(electronStore.pendingStoreWrites).toEqual([]);
    const saved = { autoRun: { enabled: false }, [key]: value };
    expect(backend.data).toEqual(saved);
    quit(session1);

    const session2 = startSession();
    await waitFor(() => {
      expect(session2.result.current.store.storeState).toEqual(saved);
    });
    expect(backend.data).toEqual(saved);
    quit(session2);
  });

  it('saves the queue again when a sent entry could not be removed mid-session', async () => {
    let isFull = false;
    const session = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session.result.current.store.storeState).toBeDefined();
    });
    backend.reachable = false;
    await setKey(session, 'autoRun', { enabled: false });
    expect(electronStore.pendingStoreWrites).toHaveLength(1);

    backend.reachable = true;
    isFull = true;
    await setKey(session, 'autoRun', { enabled: true });
    expect(electronStore.pendingStoreWrites).toHaveLength(1);
    expect(getQueueSaveLogLines()).toEqual([failedSaveOf('autoRun')]);

    isFull = false;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');
    expect(electronStore.pendingStoreWrites).toEqual([]);
    quit(session);
  });

  it('saves the queue again when only superseded entries could not be removed', async () => {
    electronStore.pendingStoreWrites = [
      { key: 'autoRun', op: 'set', value: { enabled: false } },
    ];
    beginWrite('autoRun');
    let isFull = true;
    const session = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session.result.current.store.storeState).toEqual({});
    });
    expect(getQueueSaveLogLines()).toEqual([failedSaveOf('autoRun')]);

    isFull = false;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');
    expect(electronStore.pendingStoreWrites).toEqual([]);
    expect(backend.data.autoRun).toBeUndefined();
    quit(session);
  });

  it('saves a failed write with the next one when the disk was full too', async () => {
    let isFull = true;
    const session = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session.result.current.store.storeState).toBeDefined();
    });
    backend.reachable = false;
    await setKey(session, 'autoRun', { enabled: false });
    expect(electronStore.pendingStoreWrites).toBeUndefined();

    backend.reachable = true;
    isFull = false;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');
    expect(electronStore.pendingStoreWrites).toEqual([
      { key: 'autoRun', op: 'set', value: { enabled: false } },
    ]);

    await setKey(session, 'lastSelectedServiceConfigId', 'svc-2');
    expect(getQueueSaveLogLines()).toEqual([
      failedSaveOf('autoRun'),
      SAVED_AGAIN,
    ]);
    quit(session);
  });

  it('names only the writes at risk, over several saves', async () => {
    let isFull = true;
    const session = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session.result.current.store.storeState).toBeDefined();
    });
    backend.reachable = false;
    await setKey(session, 'autoRun', { enabled: false });
    await setKey(session, 'trader', { isInitialFunded: true });

    backend.reachable = true;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');

    isFull = false;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-2');

    backend.reachable = false;
    isFull = true;
    await setKey(session, 'optimus', { isInitialFunded: true });

    expect(getQueueSaveLogLines()).toEqual([
      failedSaveOf('autoRun'),
      failedSaveOf('autoRun, trader'),
      failedSaveOf('autoRun, trader'),
      SAVED_AGAIN,
      failedSaveOf('optimus'),
    ]);
    quit(session);
  });

  it('removes malformed entries later when the disk was full, and names no write', async () => {
    electronStore.pendingStoreWrites = [{ op: 'set' }];
    let isFull = true;
    const session = startSession({ isDiskFull: () => isFull });
    await waitFor(() => {
      expect(session.result.current.store.storeState).toEqual({});
    });
    expect(getQueueSaveLogLines()).toEqual([
      'pearl_store: Failed to save the write queue: disk full',
    ]);

    isFull = false;
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');
    expect(electronStore.pendingStoreWrites).toEqual([]);
    quit(session);
  });

  it('drops a write made after loading failed, also when none was waiting', () => {
    const logEvent = jest.fn();
    (window as unknown as Record<string, unknown>).electronAPI = { logEvent };
    markStoreFailed();
    const send = jest.fn().mockResolvedValue(undefined);
    void sendOnceStoreLoaded('trader', send);
    expect(send).not.toHaveBeenCalled();
    expect(logEvent.mock.calls).toEqual([
      ["pearl_store: Dropped the write of 'trader': the store could not load"],
    ]);
  });

  it('carries the queue across a launch where the backend is still down', async () => {
    const session1 = startSession();
    await waitFor(() => {
      expect(session1.result.current.store.storeState).toBeDefined();
    });

    backend.reachable = false;
    await setKey(session1, 'autoRun', { enabled: false });
    quit(session1);

    // Second launch, backend still unreachable: nothing is sent, and the queue stays.
    const session2 = startSession();
    await waitFor(() => {
      expect(mockGetStore).toHaveBeenCalledTimes(2);
    });
    expect(mockSetStoreKey).toHaveBeenCalledTimes(1);
    expect(electronStore.pendingStoreWrites).toEqual([
      { key: 'autoRun', op: 'set', value: { enabled: false } },
    ]);
    quit(session2);

    // Third launch, backend healthy: the setting is restored.
    backend.reachable = true;
    const session3 = startSession();
    await waitFor(() => {
      expect(session3.result.current.store.storeState).toEqual({
        autoRun: { enabled: false },
      });
    });

    expect(electronStore.pendingStoreWrites).toEqual([]);
    quit(session3);
  });

  it('writes nothing to the queue while the backend is healthy', async () => {
    const session = startSession();
    await waitFor(() => {
      expect(session.result.current.store.storeState).toBeDefined();
    });

    await setKey(session, 'autoRun', { enabled: false });
    await setKey(session, 'lastSelectedServiceConfigId', 'svc-1');

    expect(electronStore.pendingStoreWrites).toBeUndefined();
    expect(backend.data).toEqual({
      autoRun: { enabled: false },
      lastSelectedServiceConfigId: 'svc-1',
    });
    quit(session);
  });

  it('completes a migration delete that failed at shutdown', async () => {
    // The lastSelectedAgentType migration: write the new key, drop the legacy
    // one. The delete is the half that used to be lost.
    backend.data = { lastSelectedAgentType: 'trader' };

    const session1 = startSession();
    await waitFor(() => {
      expect(session1.result.current.store.storeState).toBeDefined();
    });

    backend.reachable = false;
    await act(async () => {
      await session1.result.current.electron.store?.delete?.(
        'lastSelectedAgentType',
      );
    });

    expect(electronStore.pendingStoreWrites).toEqual([
      { key: 'lastSelectedAgentType', op: 'delete' },
    ]);
    expect(backend.data.lastSelectedAgentType).toBe('trader'); // still there
    quit(session1);

    // Next launch: the store is read again after the delete, so
    // the migration does not see the legacy key again.
    backend.reachable = true;
    const session2 = startSession();
    await waitFor(() => {
      expect(session2.result.current.store.storeState).toEqual({});
    });

    expect(backend.data.lastSelectedAgentType).toBeUndefined();
    expect(electronStore.pendingStoreWrites).toEqual([]);
    quit(session2);
  });

  it('does not replay queued writes over a reset that lands mid-flush', async () => {
    // Two writes are queued from the previous session.
    electronStore.pendingStoreWrites = [
      { key: 'autoRun', op: 'set', value: { enabled: true } },
      { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-1' },
    ];
    backend.data = {};

    // Hold the first replayed write open so the reset interleaves with it.
    let releaseFirstWrite!: () => void;
    let signalFirstWriteStarted!: () => void;
    const firstWriteStarted = new Promise<void>((resolve) => {
      signalFirstWriteStarted = resolve;
    });

    let isFirstWrite = true;
    mockSetStoreKey.mockImplementation((key: string, value: unknown) => {
      if (!backend.reachable) return failedToFetch();
      if (isFirstWrite) {
        isFirstWrite = false;
        return new Promise<void>((resolveWrite) => {
          releaseFirstWrite = () => {
            backend.data[key] = value;
            resolveWrite();
          };
          signalFirstWriteStarted();
        });
      }
      backend.data[key] = value;
      return Promise.resolve(undefined);
    });

    const session = startSession();
    await firstWriteStarted;

    // The user resets their account while the replay is still in flight.
    // clear() must wait for that write rather than racing its deletes.
    let clearDone = false;
    const clearing = act(async () => {
      await session.result.current.electron.store?.clear?.();
      clearDone = true;
    });

    await Promise.resolve();
    expect(clearDone).toBe(false); // still waiting on the in-flight write

    releaseFirstWrite();
    await clearing;

    // The delete wins: the replayed value does not survive the reset...
    expect(backend.data.autoRun).toBeUndefined();
    // ...and the second queued entry never replays at all.
    expect(backend.data.lastSelectedServiceConfigId).toBeUndefined();
    expect(mockSetStoreKey).toHaveBeenCalledTimes(1);

    // The aborted flush must not write the queue back over the cleared slot.
    expect(electronStore.pendingStoreWrites).toBeUndefined();
    quit(session);
  });
});
