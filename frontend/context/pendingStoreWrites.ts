import { StoreService } from '@/service/StoreService';
import { findElectronApiFunction, logToElectron } from '@/utils/electronWindow';
import { toErrorText } from '@/utils/error';

/**
 * Durable queue of backend-bound store writes that failed.
 *
 * When a write to pearl_store.json fails — typically because the Python backend
 * is unreachable during shutdown — the value is queued here and persisted to
 * electron-store, which survives the restart. StoreProvider replays the queue on
 * the next launch once the store has loaded, then reads it again, so the user's
 * last intent wins over the stale backend snapshot.
 *
 * The state is process-wide rather than React state, so it lives outside both
 * providers — same pattern as pearlStoreEventBus.
 */

/** Which mutation a queued entry replays. `value` is unused for deletes. */
export type PendingStoreOp = 'set' | 'delete';

export type PendingStoreWrite = {
  key: string;
  op: PendingStoreOp;
  value?: unknown;
};

/** electron-store key holding the queue across restarts. */
export const PENDING_STORE_WRITES_KEY = 'pendingStoreWrites';

type RawStoreSet = (key: string, value: unknown) => Promise<void>;

/** Append to the Pearl log (electron.log) for support diagnostics. */
export const logStoreEvent = (msg: string) => {
  logToElectron(`pearl_store: ${msg}`);
};

let queue: PendingStoreWrite[] = [];

/** The queue on disk may hold entries that were already sent, so the next save must not be skipped. */
let isDiskQueueStale = false;

// Sequence of the latest mutation issued for each key this session. Writes have
// no timeout, so a wedged socket can reject minutes later — long after the user
// has replaced that value. A rejection may only enqueue while it is still the
// latest mutation for its key.
let writeSeq = 0;
const latestSeqByKey = new Map<string, number>();

let flushAborted = false;
let flushInFlight: Promise<unknown> | null = null;

let storeLoad: 'loading' | 'loaded' | 'failed' = 'loading';
let waitingForStore: Array<{ key: string; send: () => void }> = [];

/** Lets the backend writes go that waited for the store to load. */
export const markStoreLoaded = () => {
  storeLoad = 'loaded';
  waitingForStore.forEach(({ send }) => send());
  waitingForStore = [];
};

/** A store that can't be read is never written to: until it loads, the promise stays pending. */
export const sendOnceStoreLoaded = (
  key: string,
  send: () => Promise<void>,
): Promise<void> => {
  if (storeLoad === 'loaded') return send();
  if (storeLoad === 'failed') {
    logStoreEvent(`Dropped the write of '${key}': the store could not load`);
    return new Promise(() => {});
  }
  logStoreEvent(`Holding the write of '${key}' until the store has loaded`);
  return new Promise((resolve, reject) => {
    waitingForStore.push({ key, send: () => send().then(resolve, reject) });
  });
};

/** For when the store could not be loaded: what waited for it, and any later write, is lost. */
export const dropHeldWrites = () => {
  storeLoad = 'failed';
  if (waitingForStore.length === 0) return;
  const keys = waitingForStore.map(({ key }) => key).join(', ');
  logStoreEvent(`Dropped the held writes of: ${keys}`);
  waitingForStore = [];
};

/**
 * Write the live queue to electron-store via raw IPC.
 *
 * Always snapshots current state rather than a caller's local copy, so
 * concurrent callers converge instead of racing a stale array onto disk.
 * Returns the write so callers can await durability — undefined when the IPC
 * bridge is unavailable, which callers report as memory-only queueing.
 */
const persist = (): Promise<void> | undefined => {
  const rawStoreSet = findElectronApiFunction<RawStoreSet>('store.set');
  if (!rawStoreSet) {
    isDiskQueueStale = true;
    return undefined;
  }

  return rawStoreSet(PENDING_STORE_WRITES_KEY, [...queue]).then(
    () => {
      isDiskQueueStale = false;
    },
    (error) => {
      isDiskQueueStale = true;
      logStoreEvent(
        `Failed to persist write queue (${queue.length} entries lost on restart): ${error}`,
      );
      console.error('Failed to persist pending write queue:', error);
    },
  );
};

/**
 * Record a mutation about to be issued for `key` and return its sequence.
 * Pass the sequence to `enqueueFailedWrite` so a rejection arriving after a
 * newer mutation is discarded rather than queued. Deletes call this too, so a
 * late set failure cannot resurrect a key the user has since removed.
 */
export const beginWrite = (key: string) => {
  writeSeq += 1;
  latestSeqByKey.set(key, writeSeq);
  return writeSeq;
};

/**
 * Queue a failed mutation for replay on the next launch, unless a newer
 * mutation for the same key has since been issued.
 *
 * Keeps only the latest entry per key, so a set followed by a delete collapses
 * to the delete: replaying a stale earlier value would clobber whatever the
 * user did afterwards. The fresh entry is appended, so the last mutation of any
 * key is last in the queue and the relative order of other keys is preserved.
 */
const enqueueFailedOp = (
  entry: PendingStoreWrite,
  seq: number,
): Promise<void> | undefined => {
  const { key, op } = entry;

  if (latestSeqByKey.get(key) !== seq) {
    logStoreEvent(
      `Discarded late ${op} failure for '${key}' — superseded by a newer mutation`,
    );
    return undefined;
  }

  queue = [...queue.filter((queued) => queued.key !== key), entry];
  const persisted = persist();

  logStoreEvent(
    persisted
      ? `Enqueued failed ${op} for '${key}' (${queue.length} pending)`
      : `Queued failed ${op} for '${key}' in memory only — store.set IPC unavailable, it will not survive a restart`,
  );
  return persisted;
};

/** Queue a failed `store.set`. */
export const enqueueFailedWrite = (key: string, value: unknown, seq: number) =>
  enqueueFailedOp({ key, op: 'set', value }, seq);

/** Queue a failed `store.delete`. */
export const enqueueFailedDelete = (key: string, seq: number) =>
  enqueueFailedOp({ key, op: 'delete' }, seq);

/**
 * Drop any queued write for a key that has just been persisted (or deleted)
 * successfully — replaying it on the next launch would undo the newer value.
 */
export const dropQueuedWritesFor = (key: string): Promise<void> | undefined => {
  if (!queue.some((entry) => entry.key === key)) {
    return isDiskQueueStale ? persist() : undefined;
  }

  queue = queue.filter((entry) => entry.key !== key);
  const persisted = persist();

  logStoreEvent(
    persisted
      ? `Dropped superseded queued write for '${key}'`
      : `Dropped superseded queued write for '${key}' in memory only — store.set IPC unavailable, the stale entry remains on disk`,
  );
  return persisted;
};

/**
 * Drop the queue and stop any in-flight startup flush. Used by `store.clear`:
 * the reset deletes backend keys, so neither the queued writes nor the replay
 * still in progress may reach the backend afterwards.
 */
export const abortPendingWriteFlush = () => {
  queue = [];
  flushAborted = true;
};

/** Register (or clear) the startup flush, so `store.clear` can wait for it. */
export const setPendingWriteFlush = (flush: Promise<unknown> | null) => {
  flushInFlight = flush;
};

/** Resolves once any in-flight startup flush has settled. Never rejects. */
export const awaitPendingWriteFlush = () =>
  flushInFlight
    ? flushInFlight.then(
        () => {},
        () => {},
      )
    : Promise.resolve();

/**
 * Narrow whatever electron-store handed back to well-formed entries.
 * `store.get` is typed `unknown` and the file is user-writable, so a bad entry
 * would otherwise reach StoreService.setStoreKey(undefined, undefined).
 *
 * A missing `op` reads as `'set'` — entries written by an rc build from before
 * deletes were queued had no `op` field.
 */
const toPendingStoreWrites = (value: unknown): PendingStoreWrite[] => {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return [];

    const { key, op, value: entryValue } = entry as Partial<PendingStoreWrite>;
    if (typeof key !== 'string' || key.length === 0) return [];
    if (op !== undefined && op !== 'set' && op !== 'delete') return [];

    return [{ key, op: op ?? 'set', value: entryValue }];
  });
};

type FlushDeps = {
  /** Reads the persisted queue from electron-store. */
  storeGet: (key: string) => Promise<unknown>;
  /** Writes the queue back to electron-store. */
  storeSet: (key: string, value: unknown) => Promise<void>;
  /** Appends to the Pearl log. */
  log: (msg: string) => void;
  /** True once the owning provider has unmounted. */
  isCancelled: () => boolean;
};

/**
 * Replay writes queued by a previous session, and return how many reached the
 * backend. Failure is non-fatal — anything still failing stays queued for the
 * next launch.
 */
export const flushPendingWrites = async ({
  storeGet,
  storeSet,
  log,
  isCancelled,
}: FlushDeps): Promise<number> => {
  const persisted = await storeGet(PENDING_STORE_WRITES_KEY);
  const parsed = toPendingStoreWrites(persisted);
  const discarded =
    (Array.isArray(persisted) ? persisted.length : 0) - parsed.length;

  if (discarded > 0) {
    log(`Discarded ${discarded} malformed pending write(s)`);
    console.error(
      `[StoreProvider] Discarded ${discarded} malformed pending write(s)`,
    );
  }

  // A write made this session is newer than anything an earlier one left on disk.
  const replayable = parsed.filter((entry) => !latestSeqByKey.has(entry.key));
  const superseded = parsed.length - replayable.length;
  if (superseded > 0) {
    log(`Skipped ${superseded} pending write(s) superseded this session`);
  }

  // Adopt the previous session's queue before replaying it, so a write that
  // fails later in this session merges with these entries rather than
  // overwriting them on disk.
  queue = [...replayable];

  const saveQueue = async () => {
    try {
      await storeSet(PENDING_STORE_WRITES_KEY, [...queue]);
      isDiskQueueStale = false;
    } catch (error) {
      isDiskQueueStale = true;
      const keys = parsed.map(({ key }) => key).join(', ');
      log(
        `Failed to save the queue after the flush, so these can be sent again: ${keys}: ${toErrorText(error)}`,
      );
      console.error('[StoreProvider] Saving the write queue failed:', error);
    }
  };

  if (replayable.length === 0) {
    // Don't re-read discarded or superseded entries on every launch.
    if (discarded > 0 || superseded > 0) {
      await saveQueue();
    }
    return 0;
  }

  log(`Flushing ${replayable.length} pending write(s) to backend`);

  // Replay sequentially, not concurrently — concurrent writes to the same key
  // would land in a non-deterministic order.
  const succeeded: PendingStoreWrite[] = [];
  const failedKeys: string[] = [];
  let aborted = false;

  for (const entry of replayable) {
    // Re-checked every iteration, not just before the loop: `store.clear` can
    // land mid-replay, and a write sent after its delete would put the key
    // back in pearl_store.json.
    if (isCancelled() || flushAborted) {
      aborted = true;
      break;
    }
    // Compared by identity: the loop and the queue share the same objects.
    if (!queue.includes(entry)) continue;

    try {
      if (entry.op === 'delete') {
        await StoreService.deleteStoreKey(entry.key);
      } else {
        await StoreService.setStoreKey(entry.key, entry.value);
      }
      succeeded.push(entry);
    } catch (error) {
      failedKeys.push(entry.key);
      log(`Flush failed for '${entry.key}': ${toErrorText(error)}`);
    }
  }

  if (aborted) {
    // The queue belongs to whoever aborted us — don't write it back.
    log(
      `Flush aborted after ${succeeded.length} write(s) — store cleared or provider unmounted`,
    );
    return succeeded.length;
  }

  // Drop what landed, keeping anything queued since the flush began. Identity
  // comparison so a fresh failure for the same key is never dropped.
  const flushed = new Set(succeeded);
  queue = queue.filter((entry) => !flushed.has(entry));
  await saveQueue();

  if (failedKeys.length === 0) {
    log(`Flushed ${succeeded.length} pending write(s) successfully`);
  } else {
    log(
      `Flushed ${succeeded.length} write(s), ${failedKeys.length} still pending`,
    );
    console.error(
      `[StoreProvider] ${failedKeys.length} pending write(s) could not be flushed: ${failedKeys.join(', ')}`,
    );
  }
  return succeeded.length;
};

/** Read the in-memory queue. Used by tests only. */
export const getPendingWriteQueue = () => [...queue];

/** Reset all queue state. Used by tests only. */
export const resetPendingStoreWrites = () => {
  queue = [];
  writeSeq = 0;
  latestSeqByKey.clear();
  flushAborted = false;
  flushInFlight = null;
  storeLoad = 'loading';
  isDiskQueueStale = false;
  waitingForStore = [];
};
