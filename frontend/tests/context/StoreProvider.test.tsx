import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, PropsWithChildren, useContext } from 'react';

import { ElectronApiContext } from '../../context/ElectronApiProvider';
import {
  registerPearlStoreDeleteHandler,
  registerPearlStoreSetHandler,
} from '../../context/pearlStoreEventBus';
import {
  beginWrite,
  dropQueuedWritesFor,
  resetPendingStoreWrites,
  sendOnceStoreLoaded,
} from '../../context/pendingStoreWrites';
import { StoreContext, StoreProvider } from '../../context/StoreProvider';
import { StoreService } from '../../service/StoreService';
import { PearlStore } from '../../types/ElectronApi';
import { deferred } from '../helpers/deferred';

jest.mock('../../service/StoreService', () => ({
  StoreService: {
    getStore: jest.fn(),
    setStoreKey: jest.fn(),
    deleteStoreKey: jest.fn(),
  },
}));

// Mock the event bus — capture registered handlers so tests can invoke them.
jest.mock('../../context/pearlStoreEventBus', () => ({
  registerPearlStoreSetHandler: jest.fn(),
  registerPearlStoreDeleteHandler: jest.fn(),
  emitPearlStoreSet: jest.fn(),
  emitPearlStoreDelete: jest.fn(),
}));

const mockGetStore = StoreService.getStore as jest.Mock;
const mockRegisterSet = registerPearlStoreSetHandler as jest.Mock;
const mockRegisterDelete = registerPearlStoreDeleteHandler as jest.Mock;

/**
 * Wraps StoreProvider with an ElectronApiContext.
 * Migration is a no-op when getStore returns non-empty data (most tests).
 */
const makeWrapper = (electronValue?: object) => {
  const Wrapper = ({ children }: PropsWithChildren) => {
    const defaultElectron = {
      store: {
        get: jest.fn().mockImplementation((key: string) =>
          // Migration already done — skip in most tests
          Promise.resolve(
            key === 'pearlStoreMigrationComplete' ||
              key === 'pearlStoreAutoRunRepaired'
              ? true
              : undefined,
          ),
        ),
        set: jest.fn().mockResolvedValue(undefined),
      },
    };
    return createElement(
      ElectronApiContext.Provider,
      { value: electronValue ?? defaultElectron },
      createElement(StoreProvider, null, children),
    );
  };
  return Wrapper;
};

describe('StoreProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads initial store state from StoreService.getStore()', async () => {
    const mockStoreData: PearlStore = {
      firstStakingRewardAchieved: true,
      lastSelectedServiceConfigId: 'trader-1',
    };
    mockGetStore.mockResolvedValue(mockStoreData);

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.storeState).toEqual(mockStoreData);
    });
    expect(result.current.isStoreFailed).toBe(false);

    expect(mockGetStore).toHaveBeenCalled();
  });

  it('provides undefined storeState before StoreService.getStore() resolves', () => {
    // Never resolves during this test
    mockGetStore.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    expect(result.current.storeState).toBeUndefined();
    expect(result.current.isStoreFailed).toBe(false);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('HTTP 500'))],
    ['hangs', () => new Promise(() => {})],
  ])(
    'gives up after 30 seconds when reading the store %s, without an empty store',
    async (_, getStore) => {
      jest.useFakeTimers();
      mockGetStore.mockImplementation(getStore);
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeWrapper(),
      });
      await act(() => jest.advanceTimersByTimeAsync(29_999));
      expect(result.current.isStoreFailed).toBe(false);
      await act(() => jest.advanceTimersByTimeAsync(1));
      expect(result.current).toEqual({
        storeState: undefined,
        isStoreFailed: true,
      });

      const tries = mockGetStore.mock.calls.length;
      await act(() => jest.advanceTimersByTimeAsync(30_000));
      expect(mockGetStore).toHaveBeenCalledTimes(tries);

      consoleSpy.mockRestore();
      jest.useRealTimers();
    },
  );

  it('provides empty storeState when StoreService.getStore() returns {}', async () => {
    mockGetStore.mockResolvedValue({});

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.storeState).toEqual({});
    });
  });

  it('handles undefined store gracefully (no migration attempted)', async () => {
    mockGetStore.mockResolvedValue({});

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper({ store: undefined }),
    });

    // storeState should still load from StoreService.getStore()
    await waitFor(() => {
      expect(result.current.storeState).toEqual({});
    });
  });

  it('retries hydration on failure and succeeds on subsequent attempt', async () => {
    jest.useFakeTimers();

    const mockStoreData: PearlStore = { firstStakingRewardAchieved: true };
    const storeError = new Error('backend unavailable');
    mockGetStore
      .mockRejectedValueOnce(storeError)
      .mockResolvedValueOnce(mockStoreData);

    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    // First attempt fails
    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith(
        '[StoreProvider] Hydration failed:',
        storeError,
      );
    });

    // Advance past retry delay (3 seconds)
    jest.advanceTimersByTime(3000);

    // Second attempt succeeds
    await waitFor(() => {
      expect(result.current.storeState).toEqual(mockStoreData);
    });

    consoleSpy.mockRestore();
    jest.useRealTimers();
  });

  it('queues writes that arrive before hydration and applies them after', async () => {
    // Delay hydration so we can inject writes before it resolves.
    let resolveGetStore!: (data: PearlStore) => void;
    mockGetStore.mockReturnValue(
      new Promise<PearlStore>((resolve) => {
        resolveGetStore = resolve;
      }),
    );

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    // Simulate a write arriving before hydration via the registered event bus handler.
    const setHandler = mockRegisterSet.mock.calls[0][0] as (
      key: string,
      value: unknown,
    ) => void;
    setHandler('autoRun', { enabled: true });

    // Now resolve hydration with backend data.
    resolveGetStore({ firstStakingRewardAchieved: true });

    // After hydration, the queued write is applied on top of backend data.
    await waitFor(() => {
      expect(result.current.storeState).toEqual({
        firstStakingRewardAchieved: true,
        autoRun: { enabled: true },
      });
    });
  });

  it('queues deletes that arrive before hydration and applies them after', async () => {
    let resolveGetStore!: (data: PearlStore) => void;
    mockGetStore.mockReturnValue(
      new Promise<PearlStore>((resolve) => {
        resolveGetStore = resolve;
      }),
    );

    const { result } = renderHook(() => useContext(StoreContext), {
      wrapper: makeWrapper(),
    });

    // Simulate a delete arriving before hydration.
    const deleteHandler = mockRegisterDelete.mock.calls[0][0] as (
      key: string,
    ) => void;
    deleteHandler('firstStakingRewardAchieved');

    // Resolve hydration with data that includes the key to be deleted.
    resolveGetStore({
      firstStakingRewardAchieved: true,
      lastSelectedServiceConfigId: 'svc-1',
    });

    // After hydration, the queued delete is applied — key is removed.
    await waitFor(() => {
      expect(result.current.storeState).toEqual({
        lastSelectedServiceConfigId: 'svc-1',
      });
    });
  });

  describe('flush pending writes', () => {
    const mockSetStoreKey = StoreService.setStoreKey as jest.Mock;

    /** Wrapper that returns pending writes from electron-store get. */
    const makeFlushWrapper = (pendingWrites: unknown) => {
      const storeSet = jest.fn().mockResolvedValue(undefined);
      const Wrapper = ({ children }: PropsWithChildren) => {
        const electron = {
          store: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'pendingStoreWrites')
                return Promise.resolve(pendingWrites);
              if (key === 'pearlStoreMigrationComplete')
                return Promise.resolve(true);
              if (key === 'pearlStoreAutoRunRepaired')
                return Promise.resolve(true);
              return Promise.resolve(undefined);
            }),
            set: storeSet,
          },
        };
        return createElement(
          ElectronApiContext.Provider,
          { value: electron },
          createElement(StoreProvider, null, children),
        );
      };
      return { Wrapper, storeSet };
    };

    beforeEach(() => {
      resetPendingStoreWrites();
      mockSetStoreKey.mockResolvedValue(undefined);
    });

    // Some cases install custom implementations; jest.clearAllMocks() does not
    // clear those, so drop them before the next suite runs.
    afterEach(() => {
      mockSetStoreKey.mockReset();
      mockGetStore.mockReset();
    });

    it('skips an entry a successful in-session write superseded mid-flush', async () => {
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-1' },
      ]);
      mockGetStore.mockResolvedValue({});

      // While autoRun replays, a live write for the second key succeeds and
      // drops it from the queue. Replaying it would revert that newer value.
      mockSetStoreKey.mockImplementation((key: string) => {
        if (key === 'autoRun')
          dropQueuedWritesFor('lastSelectedServiceConfigId');
        return Promise.resolve(undefined);
      });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockSetStoreKey).toHaveBeenCalledTimes(1);
      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun', {
        enabled: false,
      });
    });

    it('replays a queued delete via deleteStoreKey', async () => {
      const mockDeleteStoreKey = StoreService.deleteStoreKey as jest.Mock;
      mockDeleteStoreKey.mockResolvedValue(undefined);
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'lastSelectedAgentType', op: 'delete' },
      ]);
      mockGetStore.mockResolvedValue({});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockDeleteStoreKey).toHaveBeenCalledWith('lastSelectedAgentType');
      expect(mockSetStoreKey).not.toHaveBeenCalled();
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);
    });

    it('replays an entry with no op as a set', async () => {
      // Entries persisted by an rc build from before deletes were queued.
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', value: { enabled: false } },
      ]);
      mockGetStore.mockResolvedValue({});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun', {
        enabled: false,
      });
    });

    it('hydrates anyway when store IPC has no registered handler', async () => {
      // If the electron-store constructor throws (e.g. a schema violation),
      // main.js logs and swallows it, so no store IPC handler is registered.
      // The preload functions still exist, so the missing-bridge guard does not
      // fire — every invoke just rejects instead.
      const Wrapper = ({ children }: PropsWithChildren) => {
        const electron = {
          logEvent: jest.fn(),
          store: {
            get: jest
              .fn()
              .mockRejectedValue(
                new Error("No handler registered for 'store-get'"),
              ),
            set: jest.fn().mockResolvedValue(undefined),
          },
        };
        return createElement(
          ElectronApiContext.Provider,
          { value: electron },
          createElement(StoreProvider, null, children),
        );
      };
      mockGetStore.mockResolvedValue({ autoRun: { enabled: true } });

      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: true },
        });
      });

      consoleSpy.mockRestore();
    });

    it('skips entries for keys already written this session', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      mockGetStore.mockResolvedValue({});

      // A write for this key was issued before the flush read the queue, so the
      // persisted entry is already stale — it must not replay over it.
      beginWrite('autoRun');

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockSetStoreKey).not.toHaveBeenCalled();
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);
    });

    it('flushes pending writes to backend', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      mockGetStore.mockResolvedValue({ autoRun: { enabled: false } });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // setStoreKey should be called for the pending write
      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun', {
        enabled: false,
      });

      // Queue should be cleared after successful flush
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);
    });

    it('flushes only once the store has loaded, then reads it again', async () => {
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);

      const callOrder: string[] = [];
      let backendStore: PearlStore = { autoRun: { enabled: true } };
      mockSetStoreKey.mockImplementation(() => {
        callOrder.push('setStoreKey');
        backendStore = { autoRun: { enabled: false } };
        return Promise.resolve(undefined);
      });
      mockGetStore.mockImplementation(() => {
        callOrder.push('getStore');
        return Promise.resolve(backendStore);
      });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: false },
        });
      });
      expect(callOrder).toEqual(['getStore', 'setStoreKey', 'getStore']);
    });

    it('reads the store again when a replay landed but the queue could not be saved', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      storeSet.mockRejectedValue(new Error('disk full'));
      mockGetStore
        .mockResolvedValueOnce({ autoRun: { enabled: true } })
        .mockResolvedValue({ autoRun: { enabled: false } });
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });
      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: false },
        });
      });
      expect(mockSetStoreKey).toHaveBeenCalledTimes(1);
      consoleSpy.mockRestore();
    });

    it('shows the store as it is after the replay when reading it again fails once', async () => {
      jest.useFakeTimers();
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      mockGetStore
        .mockResolvedValueOnce({ autoRun: { enabled: true } })
        .mockRejectedValueOnce(new Error('HTTP 500'))
        .mockResolvedValue({ autoRun: { enabled: false } });
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });
      await act(() => jest.advanceTimersByTimeAsync(3_000));
      expect(result.current.storeState).toEqual({
        autoRun: { enabled: false },
      });
      consoleSpy.mockRestore();
      jest.useRealTimers();
    });

    it('reads the store again when only some of the queued writes landed', async () => {
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-1' },
      ]);
      mockSetStoreKey
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('HTTP 500'));
      mockGetStore
        .mockResolvedValueOnce({ autoRun: { enabled: true } })
        .mockResolvedValue({ autoRun: { enabled: false } });
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });
      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: false },
        });
      });
      consoleSpy.mockRestore();
    });

    it('sends no queued write when the store answers after loading was given up', async () => {
      jest.useFakeTimers();
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      const answer = deferred<PearlStore>();
      mockGetStore.mockReturnValue(answer.promise);

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });
      await act(() => jest.advanceTimersByTimeAsync(30_000));
      expect(result.current.isStoreFailed).toBe(true);
      answer.resolve({});
      await act(() => jest.advanceTimersByTimeAsync(1_000));

      expect(mockSetStoreKey).not.toHaveBeenCalled();
      jest.useRealTimers();
    });

    it('ends a replay under way once loading is given up', async () => {
      jest.useFakeTimers();
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-1' },
      ]);
      const firstWrite = deferred<void>();
      mockGetStore.mockResolvedValue({});
      mockSetStoreKey.mockReturnValueOnce(firstWrite.promise);

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });
      await act(() => jest.advanceTimersByTimeAsync(30_000));
      expect(result.current.isStoreFailed).toBe(true);
      firstWrite.resolve();
      await act(() => jest.advanceTimersByTimeAsync(1_000));

      expect(mockSetStoreKey).toHaveBeenCalledTimes(1);
      expect(storeSet).not.toHaveBeenCalledWith(
        'pendingStoreWrites',
        expect.anything(),
      );
      jest.useRealTimers();
    });

    it('sends nothing to a store that cannot be read', async () => {
      jest.useFakeTimers();
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      mockGetStore.mockRejectedValue(new Error('HTTP 500'));
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const logged: string[] = [];
      (window as unknown as Record<string, unknown>).electronAPI = {
        logEvent: (message: string) => logged.push(message),
      };
      const sendNewWrite = jest.fn().mockResolvedValue(undefined);
      void sendOnceStoreLoaded('autoRun', sendNewWrite);

      renderHook(() => useContext(StoreContext), { wrapper: Wrapper });
      await act(() => jest.advanceTimersByTimeAsync(60_000));

      expect(mockSetStoreKey).not.toHaveBeenCalled();
      expect(sendNewWrite).not.toHaveBeenCalled();
      expect(logged).toEqual([
        "pearl_store: Holding the write of 'autoRun' until the store has loaded",
        'pearl_store: Dropped the held writes of: autoRun',
      ]);

      void sendOnceStoreLoaded('trader', sendNewWrite);
      expect(sendNewWrite).not.toHaveBeenCalled();
      expect(logged.at(-1)).toBe(
        "pearl_store: Dropped the write of 'trader': the store could not load",
      );
      delete (window as unknown as Record<string, unknown>).electronAPI;
      consoleSpy.mockRestore();
      jest.useRealTimers();
    });

    it('sends the writes that waited, in order, once the store has loaded', async () => {
      const { Wrapper } = makeFlushWrapper([]);
      mockGetStore.mockResolvedValue({});
      const sentValues: string[] = [];
      const send = (value: string) =>
        sendOnceStoreLoaded('autoRun', async () => {
          sentValues.push(value);
        });
      const sent = Promise.all([send('on'), send('off')]);
      expect(sentValues).toEqual([]);

      renderHook(() => useContext(StoreContext), { wrapper: Wrapper });
      await sent;
      expect(sentValues).toEqual(['on', 'off']);
    });

    it('replays queued writes sequentially, not concurrently', async () => {
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'autoRun', op: 'set', value: { enabled: true } },
      ]);
      mockGetStore.mockResolvedValue({});

      let inFlight = 0;
      let maxInFlight = 0;
      mockSetStoreKey.mockImplementation(() => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        return Promise.resolve().then(() => {
          inFlight -= 1;
        });
      });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // Overlapping writes to the same key would land in a random order.
      expect(maxInFlight).toBe(1);
      expect(mockSetStoreKey.mock.calls).toEqual([
        ['autoRun', { enabled: false }],
        ['autoRun', { enabled: true }],
      ]);
    });

    it('clears queue after all writes succeed', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-2' },
      ]);
      mockGetStore.mockResolvedValue({});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun', {
        enabled: false,
      });
      expect(mockSetStoreKey).toHaveBeenCalledWith(
        'lastSelectedServiceConfigId',
        'svc-2',
      );
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);
    });

    it('discards malformed entries instead of replaying them', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        null,
        'garbage',
        { value: 'no key' },
        { key: 42 },
      ]);
      mockGetStore.mockResolvedValue({});

      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // Only the well-formed entry is replayed — a bad one would reach the
      // backend as setStoreKey(undefined, undefined).
      expect(mockSetStoreKey).toHaveBeenCalledTimes(1);
      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun', {
        enabled: false,
      });
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);

      consoleSpy.mockRestore();
    });

    it('clears the slot when every persisted entry is malformed', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper(['garbage', null]);
      mockGetStore.mockResolvedValue({});

      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(mockSetStoreKey).not.toHaveBeenCalled();
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', []);

      consoleSpy.mockRestore();
    });

    it('ignores a non-array persisted value', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper({ not: 'an array' });
      mockGetStore.mockResolvedValue({ autoRun: { enabled: true } });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: true },
        });
      });

      expect(mockSetStoreKey).not.toHaveBeenCalled();
      expect(storeSet).not.toHaveBeenCalledWith(
        'pendingStoreWrites',
        expect.anything(),
      );
    });

    it('logs instead of silently skipping when the store bridge is missing', async () => {
      const logEvent = jest.fn();
      const Wrapper = ({ children }: PropsWithChildren) =>
        createElement(
          ElectronApiContext.Provider,
          { value: { logEvent } },
          createElement(StoreProvider, null, children),
        );
      mockGetStore.mockResolvedValue({});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      expect(
        logEvent.mock.calls.map((call: unknown[]) => call[0]),
      ).toContainEqual(
        expect.stringContaining('Electron store bridge unavailable'),
      );
    });

    it('keeps failed entries in queue on partial flush failure', async () => {
      const { Wrapper, storeSet } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-2' },
      ]);
      mockSetStoreKey
        .mockResolvedValueOnce(undefined) // autoRun succeeds
        .mockRejectedValueOnce(new Error('still down')); // lastSelectedServiceConfigId fails
      mockGetStore.mockResolvedValue({});

      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // Queue should contain only the failed entry
      expect(storeSet).toHaveBeenCalledWith('pendingStoreWrites', [
        { key: 'lastSelectedServiceConfigId', op: 'set', value: 'svc-2' },
      ]);

      consoleSpy.mockRestore();
    });

    it('skips flush and proceeds to hydration when queue is empty', async () => {
      const { Wrapper } = makeFlushWrapper([]);
      mockGetStore.mockResolvedValue({ autoRun: { enabled: true } });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: true },
        });
      });

      // No setStoreKey calls from flush (only hydration)
      expect(mockSetStoreKey).not.toHaveBeenCalled();
    });

    it('proceeds to hydration even when flush fails entirely', async () => {
      const { Wrapper } = makeFlushWrapper([
        { key: 'autoRun', op: 'set', value: { enabled: false } },
      ]);
      mockSetStoreKey.mockRejectedValue(new Error('backend still down'));
      mockGetStore.mockResolvedValue({ autoRun: { enabled: true } });

      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: Wrapper,
      });

      // Hydration should still complete with backend data
      await waitFor(() => {
        expect(result.current.storeState).toEqual({
          autoRun: { enabled: true },
        });
      });

      expect(mockGetStore).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('migration', () => {
    const mockSetStoreKey = StoreService.setStoreKey as jest.Mock;

    /** Wrapper where migration flags are NOT set and Electron store returns given data. */
    const makeMigrationWrapper = (electronData: Record<string, unknown>) => {
      const Wrapper = ({ children }: PropsWithChildren) => {
        const electron = {
          store: {
            get: jest
              .fn()
              .mockImplementation((key: string) =>
                Promise.resolve(electronData[key]),
              ),
            set: jest.fn().mockResolvedValue(undefined),
          },
        };
        return createElement(
          ElectronApiContext.Provider,
          { value: electron },
          createElement(StoreProvider, null, children),
        );
      };
      return Wrapper;
    };

    beforeEach(() => {
      mockSetStoreKey.mockResolvedValue(undefined);
    });

    it('phase 1: copies missing keys from Electron to backend', async () => {
      // Backend has autoRun only; Electron has autoRun + trader
      mockGetStore
        .mockResolvedValueOnce({ autoRun: { enabled: false } })
        .mockResolvedValueOnce({
          autoRun: { enabled: true },
          trader: { isInitialFunded: { 'svc-1': true } },
        });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          autoRun: { enabled: true },
          trader: { isInitialFunded: { 'svc-1': true } },
        }),
      });

      await waitFor(() => {
        expect(result.current.storeState?.trader).toEqual({
          isInitialFunded: { 'svc-1': true },
        });
      });

      // trader was missing from backend → should be migrated
      expect(mockSetStoreKey).toHaveBeenCalledWith('trader', {
        isInitialFunded: { 'svc-1': true },
      });
    });

    it('phase 1: does NOT overwrite existing backend keys', async () => {
      // Backend already has trader with correct data
      mockGetStore.mockResolvedValue({
        trader: { isInitialFunded: { 'svc-1': true } },
        autoRun: { enabled: true },
      });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          // Electron has DIFFERENT trader value (old boolean format)
          trader: { isInitialFunded: true },
          autoRun: { enabled: true },
          pearlStoreAutoRunRepaired: true,
        }),
      });

      // Wait for hydration + migration to complete
      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // THEN assert trader was never written (backend already had it)
      expect(mockSetStoreKey).not.toHaveBeenCalledWith(
        'trader',
        expect.anything(),
      );
    });

    it('phase 2: repairs autoRun.enabled via dot-notation when Electron=true but backend=false', async () => {
      mockGetStore
        .mockResolvedValueOnce({ autoRun: { enabled: false } })
        .mockResolvedValueOnce({ autoRun: { enabled: true } });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          autoRun: { enabled: true, isInitialized: true },
        }),
      });

      await waitFor(() => {
        expect(result.current.storeState?.autoRun?.enabled).toBe(true);
      });

      // Must use dot-notation, NOT overwrite the entire autoRun object
      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun.enabled', true);
    });

    it('phase 2: preserves backend autoRun fields that Electron lacks', async () => {
      // Backend has includedAgentInstances that Electron doesn't know about
      mockGetStore
        .mockResolvedValueOnce({
          autoRun: {
            enabled: false,
            isInitialized: true,
            includedAgentInstances: [{ serviceConfigId: 'svc-1', order: 0 }],
            userExcludedAgentInstances: ['svc-2'],
          },
        })
        .mockResolvedValueOnce({
          autoRun: {
            enabled: true,
            isInitialized: true,
            includedAgentInstances: [{ serviceConfigId: 'svc-1', order: 0 }],
            userExcludedAgentInstances: ['svc-2'],
          },
        });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          // Electron has old shape without multi-instance fields
          autoRun: { enabled: true, isInitialized: true },
        }),
      });

      await waitFor(() => {
        expect(result.current.storeState?.autoRun?.enabled).toBe(true);
      });

      // Dot-notation write — backend's includedAgentInstances and
      // userExcludedAgentInstances are NOT overwritten
      expect(mockSetStoreKey).toHaveBeenCalledWith('autoRun.enabled', true);
      expect(mockSetStoreKey).not.toHaveBeenCalledWith(
        'autoRun',
        expect.anything(),
      );
    });

    it('phase 2: does NOT touch autoRun when values already match', async () => {
      mockGetStore.mockResolvedValue({
        autoRun: { enabled: true, isInitialized: true },
      });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          autoRun: { enabled: true, isInitialized: true },
          pearlStoreAutoRunRepaired: true,
        }),
      });

      // Wait for hydration + migration to complete
      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // THEN assert autoRun was never written
      expect(mockSetStoreKey).not.toHaveBeenCalledWith(
        'autoRun',
        expect.anything(),
      );
      expect(mockSetStoreKey).not.toHaveBeenCalledWith(
        'autoRun.enabled',
        expect.anything(),
      );
    });

    it('sets pearlStoreMigrationComplete flag after phase 1', async () => {
      mockGetStore.mockResolvedValue({});

      const storeSet = jest.fn().mockResolvedValue(undefined);
      const Wrapper = ({ children }: PropsWithChildren) => {
        const electron = {
          store: {
            get: jest
              .fn()
              .mockImplementation((key: string) =>
                Promise.resolve(
                  key === 'trader'
                    ? { isInitialFunded: {} }
                    : key === 'autoRun'
                      ? { enabled: false }
                      : undefined,
                ),
              ),
            set: storeSet,
          },
        };
        return createElement(
          ElectronApiContext.Provider,
          { value: electron },
          createElement(StoreProvider, null, children),
        );
      };

      renderHook(() => useContext(StoreContext), { wrapper: Wrapper });

      await waitFor(() => {
        expect(storeSet).toHaveBeenCalledWith(
          'pearlStoreMigrationComplete',
          true,
        );
        expect(storeSet).toHaveBeenCalledWith(
          'pearlStoreAutoRunRepaired',
          true,
        );
      });
    });

    it('does not set migration flag when setStoreKey fails (re-migrates next launch)', async () => {
      mockGetStore.mockResolvedValue({});
      mockSetStoreKey.mockRejectedValue(new Error('write failed'));

      const storeSet = jest.fn().mockResolvedValue(undefined);

      const Wrapper = ({ children }: PropsWithChildren) => {
        const electron = {
          store: {
            get: jest
              .fn()
              .mockImplementation((key: string) =>
                Promise.resolve(
                  key === 'trader' ? { isInitialFunded: {} } : undefined,
                ),
              ),
            set: storeSet,
          },
        };
        return createElement(
          ElectronApiContext.Provider,
          { value: electron },
          createElement(StoreProvider, null, children),
        );
      };

      renderHook(() => useContext(StoreContext), { wrapper: Wrapper });

      // Wait for migration to complete (allSettled doesn't throw)
      await waitFor(() => {
        // autoRunRepaired flag is set (Phase 2 succeeds independently)
        expect(storeSet).toHaveBeenCalledWith(
          'pearlStoreAutoRunRepaired',
          true,
        );
      });

      // Migration flag should NOT be set — partial failure retries next launch
      expect(storeSet).not.toHaveBeenCalledWith(
        'pearlStoreMigrationComplete',
        true,
      );
    });

    it('skips both phases when flags are already set', async () => {
      mockGetStore.mockResolvedValue({ autoRun: { enabled: false } });

      const { result } = renderHook(() => useContext(StoreContext), {
        wrapper: makeMigrationWrapper({
          pearlStoreMigrationComplete: true,
          pearlStoreAutoRunRepaired: true,
        }),
      });

      // Wait for hydration to complete
      await waitFor(() => {
        expect(result.current.storeState).toBeDefined();
      });

      // THEN assert no backend writes happened
      expect(mockSetStoreKey).not.toHaveBeenCalled();
    });
  });
});
