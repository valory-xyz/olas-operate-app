import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { StoreService } from '@/service/StoreService';
import type { PearlStore } from '@/types/ElectronApi';
import { retryFor } from '@/utils/retryFor';

import { ElectronApiContext } from './ElectronApiProvider';
import {
  registerPearlStoreDeleteHandler,
  registerPearlStoreSetHandler,
} from './pearlStoreEventBus';
import { BACKEND_BOUND_KEYS } from './pearlStoreKeys';
import {
  flushPendingWrites,
  markStoreLoaded,
  setPendingWriteFlush,
} from './pendingStoreWrites';

export const StoreContext = createContext<{
  storeState?: PearlStore;
  /** True when the store could not be loaded; `storeState` then stays undefined. */
  isStoreFailed: boolean;
}>({
  storeState: undefined,
  isStoreFailed: false,
});

/** Apply a dot-notation key write to a store object, returning a new object. */
const applyNestedSet = (
  store: PearlStore,
  key: string,
  value: unknown,
): PearlStore => {
  const parts = key.split('.');
  if (parts.length === 1) {
    return { ...store, [key]: value };
  }
  const [head, ...rest] = parts;
  const existing = (store as Record<string, unknown>)[head];
  return {
    ...store,
    [head]: applyNestedSet(
      (typeof existing === 'object' && existing !== null
        ? existing
        : {}) as PearlStore,
      rest.join('.'),
      value,
    ),
  };
};

/** Apply a dot-notation key delete to a store object, returning a new object. */
const applyNestedDelete = (store: PearlStore, key: string): PearlStore => {
  const parts = key.split('.');
  if (parts.length === 1) {
    const next = { ...store };
    delete (next as Record<string, unknown>)[key];
    return next;
  }
  const [head, ...rest] = parts;
  const existing = (store as Record<string, unknown>)[head];
  if (typeof existing !== 'object' || existing === null) return store;
  return {
    ...store,
    [head]: applyNestedDelete(existing as PearlStore, rest.join('.')),
  };
};

type PendingOp =
  | { type: 'set'; key: string; value: unknown }
  | { type: 'delete'; key: string };

const toMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const LOG_PREFIX = 'pearl_store:';

export const StoreProvider = ({ children }: PropsWithChildren) => {
  const { store, logEvent } = useContext(ElectronApiContext);
  const [storeState, setStoreState] = useState<PearlStore>();
  const [isStoreFailed, setIsStoreFailed] = useState(false);
  const hydrationAttempted = useRef(false);

  // Stable ref so async callbacks can log without stale closures.
  const logRef = useRef(logEvent);
  logRef.current = logEvent;
  const log = (msg: string) => logRef.current?.(`${LOG_PREFIX} ${msg}`);

  // Queue for writes that arrive before hydration completes.
  // Once storeState is set, the queue is drained and all pending ops are applied.
  const pendingOpsRef = useRef<PendingOp[]>([]);
  const isHydratedRef = useRef(false);

  // Snapshot of backend store at hydration time — used by migration to decide
  // which keys are missing. Must NOT reflect post-hydration writes from other
  // hooks (e.g. useAutoRunStore), otherwise migration skips keys it should copy.
  const hydrationSnapshotRef = useRef<PearlStore>({});

  // Apply a store operation or queue it if hydration hasn't completed yet.
  const applyOrQueue = useRef({
    set: (key: string, value: unknown) => {
      if (isHydratedRef.current) {
        setStoreState((prev) =>
          prev === undefined ? prev : applyNestedSet(prev, key, value),
        );
      } else {
        pendingOpsRef.current.push({ type: 'set', key, value });
      }
    },
    delete: (key: string) => {
      if (isHydratedRef.current) {
        setStoreState((prev) =>
          prev === undefined ? prev : applyNestedDelete(prev, key),
        );
      } else {
        pendingOpsRef.current.push({ type: 'delete', key });
      }
    },
  }).current;

  // Drain pending operations after hydration, applying them on top of the
  // freshly loaded store state so no writes are lost.
  const drainPendingOps = (baseState: PearlStore): PearlStore => {
    let state = baseState;
    for (const op of pendingOpsRef.current) {
      if (op.type === 'set') {
        state = applyNestedSet(state, op.key, op.value);
      } else {
        state = applyNestedDelete(state, op.key);
      }
    }
    pendingOpsRef.current = [];
    return state;
  };

  // Register event bus handlers so ElectronApiProvider can push writes here.
  // Cleanup on unmount to prevent stale state updates.
  useEffect(() => {
    registerPearlStoreSetHandler(applyOrQueue.set);
    registerPearlStoreDeleteHandler(applyOrQueue.delete);
    return () => {
      registerPearlStoreSetHandler(() => {});
      registerPearlStoreDeleteHandler(() => {});
    };
  }, [applyOrQueue]);

  // Load initial store state from the backend HTTP API (on mount only).
  // No polling — all writes originate in the frontend so state stays in sync.
  //
  // Once it has loaded, replays the writes that failed in a previous session
  // (e.g. backend was down during shutdown), and reads it again if any landed.
  useEffect(() => {
    if (hydrationAttempted.current) return;
    hydrationAttempted.current = true;

    const controller = new AbortController();
    const { signal } = controller;

    const runFlush = async () => {
      const storeGet = store?.get;
      const storeSet = store?.set;
      if (!storeGet || !storeSet) {
        // Not silent: this is the guard on the whole reason the flush exists,
        // so a missing bridge must be visible in the Pearl log.
        log('Skipped flush — Electron store bridge unavailable');
        return 0;
      }

      return flushPendingWrites({
        storeGet,
        storeSet,
        log,
        isCancelled: () => signal.aborted,
      });
    };

    const loadStore = async () => {
      const data = await StoreService.getStore();
      if (signal.aborted) return data;

      const flush = runFlush().catch((error) => {
        log(`Flush failed: ${toMessage(error)}`);
        console.error('[StoreProvider] Flush pending writes failed:', error);
        return 0;
      });
      // Published so `store.clear` can wait for a replay in progress rather than
      // racing its deletes against it.
      setPendingWriteFlush(flush);
      const flushedCount = await flush;
      setPendingWriteFlush(null);
      return flushedCount > 0 ? StoreService.getStore() : data;
    };

    retryFor(loadStore, {
      signal,
      onFailedTry: (error) => {
        log(`Hydration failed: ${toMessage(error)}`);
        console.error('[StoreProvider] Hydration failed:', error);
      },
    }).then(
      (data) => {
        hydrationSnapshotRef.current = data;
        isHydratedRef.current = true;
        setStoreState(drainPendingOps(data));
        markStoreLoaded();
        log(`Hydrated (${Object.keys(data).length} keys)`);
      },
      (error) => {
        log(`Hydration given up: ${toMessage(error)}`);
        setIsStoreFailed(true);
      },
    );

    return () => controller.abort();
  }, []);

  // Migration: copy backend-bound keys from Electron store to pearl_store.json.
  //
  // Two phases, each gated by its own persistent flag in the Electron store:
  //
  // Phase 1 (pearlStoreMigrationComplete): Copy any Electron store key that is
  //   MISSING from the backend. Safe — never overwrites existing backend data.
  //   Handles first upgrade and partial migrations.
  //
  // Phase 2 (pearlStoreAutoRunRepaired): One-time repair for users hit by the
  //   autoRun race bug where useAutoRunStore wrote {enabled: false} before
  //   migration could copy the real value. If Electron has autoRun.enabled=true
  //   but backend has autoRun.enabled=false, overwrite backend with Electron.
  //
  // Both phases compare against hydrationSnapshotRef (not live storeState) to
  // avoid races with hooks that write during initialization.
  const migrationAttempted = useRef(false);
  useEffect(() => {
    const storeGet = store?.get;
    const storeSet = store?.set;
    if (!storeGet || !storeSet) return;
    if (!isHydratedRef.current) return;
    if (migrationAttempted.current) return;
    migrationAttempted.current = true;

    const snapshot = hydrationSnapshotRef.current;

    Promise.all([
      storeGet('pearlStoreMigrationComplete'),
      storeGet('pearlStoreAutoRunRepaired'),
    ])
      .then(async ([migrationDone, autoRunRepaired]) => {
        if (migrationDone && autoRunRepaired) {
          log('Migration already complete (flags set)');
          return;
        }

        let didWrite = false;

        // Phase 1: Copy missing keys from Electron → backend
        if (!migrationDone) {
          const entries = await Promise.all(
            BACKEND_BOUND_KEYS.map((key) =>
              storeGet(key).then((value) => ({ key, value })),
            ),
          );

          const toMigrate = entries.filter(
            ({ key, value }) =>
              value !== undefined &&
              value !== null &&
              (snapshot as Record<string, unknown>)[key] === undefined,
          );

          let allMigrationWritesSucceeded = true;

          if (toMigrate.length > 0) {
            log(
              `Migrating ${toMigrate.length} keys: ${toMigrate.map((e) => e.key).join(', ')}`,
            );

            const results = await Promise.allSettled(
              toMigrate.map(({ key, value }) =>
                StoreService.setStoreKey(key, value),
              ),
            );

            const successfulWrites = results.filter(
              (result) => result.status === 'fulfilled',
            ).length;
            const failedKeys = results
              .map((result, index) =>
                result.status === 'rejected'
                  ? toMigrate[index]?.key
                  : undefined,
              )
              .filter((key): key is keyof PearlStore => key !== undefined);

            if (successfulWrites > 0) {
              didWrite = true;
            }

            allMigrationWritesSucceeded = failedKeys.length === 0;

            if (!allMigrationWritesSucceeded) {
              log(
                `Migration partially failed for keys: ${failedKeys.join(', ')}`,
              );
            }
          } else {
            log('No Electron store keys to migrate');
          }

          // Only set the flag when all writes succeeded — partial failures
          // will re-migrate the missing keys on next launch.
          if (allMigrationWritesSucceeded) {
            await storeSet('pearlStoreMigrationComplete', true);
          }
        }

        // Phase 2: Repair autoRun if Electron had enabled=true but backend has enabled=false.
        // Tradeoff: if a user saw the race-bug disable their autoRun and intentionally
        // left it off, this one-shot repair will re-enable it. We accept this because
        // the common case is "user wants it restored" and there's no way to distinguish
        // "user accepted the bug" from "user didn't notice." Flag prevents re-run.
        if (!autoRunRepaired) {
          const electronAutoRun = (await storeGet('autoRun')) as
            | Record<string, unknown>
            | undefined;
          const backendAutoRun = snapshot.autoRun;

          if (
            electronAutoRun?.enabled === true &&
            backendAutoRun &&
            !backendAutoRun.enabled
          ) {
            log('Repairing autoRun.enabled (was lost during migration)');
            // Use dot-notation to set only the enabled flag — preserves any
            // backend-side fields (includedAgentInstances, etc.) that may
            // have been written after the race.
            await StoreService.setStoreKey('autoRun.enabled', true);
            didWrite = true;
          }

          await storeSet('pearlStoreAutoRunRepaired', true);
        }

        // Refresh storeState from backend if any writes were made
        if (didWrite) {
          const data = await StoreService.getStore();
          const finalState = drainPendingOps(data);
          setStoreState(finalState);
        }

        log('Migration complete');
      })
      .catch((error) => {
        const msg = error instanceof Error ? error.message : String(error);
        log(`Migration failed: ${msg}`);
        console.error('[StoreProvider] Migration failed:', error);
      });
  }, [store, storeState]);

  return (
    <StoreContext.Provider value={{ storeState, isStoreFailed }}>
      {children}
    </StoreContext.Provider>
  );
};
