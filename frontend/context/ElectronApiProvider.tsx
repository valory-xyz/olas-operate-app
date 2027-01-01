import { createContext, PropsWithChildren, useMemo } from 'react';

import { StoreService } from '@/service/StoreService';
import { Address } from '@/types/Address';
import {
  ConnectSessionBridgeResult,
  ConnectSettingsBridgeResult,
} from '@/types/ConnectSession';
import {
  AgentUiBounds,
  ElectronStore,
  ElectronTrayIconStatus,
  OsInfo,
  PearlStore,
} from '@/types/ElectronApi';
import {
  SwapOwnerTransactionFailure,
  SwapOwnerTransactionSuccess,
} from '@/types/Recovery';
import { getElectronApiFunction } from '@/utils/electronWindow';

import { emitPearlStoreDelete, emitPearlStoreSet } from './pearlStoreEventBus';
import { BACKEND_BOUND_KEYS, ELECTRON_NATIVE_KEYS } from './pearlStoreKeys';
import {
  abortPendingWriteFlush,
  awaitPendingWriteFlush,
  beginWrite,
  dropQueuedWritesFor,
  enqueueFailedDelete,
  enqueueFailedWrite,
  logStoreEvent,
  sendOnceStoreLoaded,
} from './pendingStoreWrites';

type ElectronApiContextProps = {
  getAppVersion?: () => Promise<string>;
  getOsInfo?: () => Promise<OsInfo>;
  setIsAppLoaded?: (isLoaded: boolean) => void;
  closeApp?: () => void;
  minimizeApp?: () => void;
  setTrayIcon?: (status: ElectronTrayIconStatus) => void;
  ipcRenderer?: {
    /** send messages to main process */
    send?: (channel: string, data: unknown) => void;
    /** listen to messages from main process, returns unsubscribe function */
    on?: (channel: string, func: (...args: unknown[]) => void) => () => void;
    /** send message to main process and get Promise response */
    invoke?: (channel: string, data: unknown) => Promise<unknown>;
    /** remove listener for messages from main process */
    removeListener?: (
      channel: string,
      func: (...args: unknown[]) => void,
    ) => void;
  };
  store?: {
    store?: () => Promise<ElectronStore>;
    get?: (key: string) => Promise<unknown>;
    set?: (key: string, value: unknown) => Promise<void>;
    delete?: (key: string) => Promise<void>;
    clear?: () => Promise<void>;
  };
  notifyAgentRunning?: () => void;
  showNotification?: (title: string, body?: string) => void;
  saveLogs?: (data: {
    store?: PearlStore;
    electronStore?: ElectronStore;
    debugData?: Record<string, unknown>;
  }) => Promise<{ success: true; dirPath: string } | { success?: false }>;
  saveLogsForSupport?: (data: {
    store?: PearlStore;
    electronStore?: ElectronStore;
    debugData?: Record<string, unknown>;
  }) => Promise<
    { success: true; filePath: string; fileName: string } | { success?: false }
  >;
  cleanupSupportLogs?: () => Promise<void>;
  readFile?: (filePath: string) => Promise<
    | {
        success: true;
        fileName: string;
        fileContent: string;
        mimeType: string;
      }
    | { success?: false; error?: string }
  >;
  openPath?: (filePath: string) => void;
  onRampWindow?: {
    show?: (
      amountToPay: number,
      networkName: string,
      cryptoCurrencyCode: string,
      walletAddress: Address,
    ) => void;
    close?: () => void;
    /**
     * @deprecated On-ramp window will be closed automatically
     * after the master EOA receives the funds.
     */
    transactionSuccess?: () => void;
    transactionFailure?: () => void;
  };
  web3AuthWindow?: {
    show?: () => void;
    close?: () => void;
    authSuccess?: (address: Address) => void;
  };
  web3AuthSwapOwnerWindow?: {
    show?: (params: {
      safeAddress: string;
      oldOwnerAddress: string;
      newOwnerAddress: string;
      backupOwnerAddress: string;
      chainId: number;
    }) => void;
    close?: () => void;
    swapSuccess?: (result: SwapOwnerTransactionSuccess) => void;
    swapFailure?: (result: SwapOwnerTransactionFailure) => void;
  };
  termsAndConditionsWindow?: {
    show?: (hash?: string) => void;
    close?: () => void;
  };
  agentUi?: {
    setBounds?: (bounds: AgentUiBounds) => Promise<void>;
    close?: () => Promise<void>;
  };
  logEvent?: (message: string) => void;
  nextLogError?: (error: Error, errorInfo: unknown) => void;
  /** IPC bridge for the OS wake-lock — used by useWakeLock during auto-run. */
  wakeLock?: {
    start?: () => Promise<void>;
    stop?: () => Promise<void>;
  };
  /** IPC bridge for the Connect agent's local server; see `connect-start-session` in electron/main.js. */
  connect?: {
    startSession?: () => Promise<ConnectSessionBridgeResult>;
    getSettings?: () => Promise<ConnectSettingsBridgeResult>;
  };
  /** IPC bridge for OTA updates — distinct from the electron-updater instance in electron/update.js */
  autoUpdater?: {
    checkForUpdates?: () => Promise<unknown>;
    downloadUpdate?: () => Promise<void>;
    cancelDownload?: () => void;
    quitAndInstall?: () => Promise<void>;
    onUpdateAvailable?: (
      cb: (info: { version: string; releaseNotes: string | null }) => void,
    ) => () => void;
    onDownloadProgress?: (
      cb: (progress: {
        percent: number;
        transferred: number;
        total: number;
        bytesPerSecond: number;
      }) => void,
    ) => () => void;
    onUpdateDownloaded?: (cb: () => void) => () => void;
    onUpdateError?: (cb: (err: { message: string }) => void) => () => void;
    onUpdateNotAvailable?: (cb: () => void) => () => void;
  };
};

export const ElectronApiContext = createContext<ElectronApiContextProps>({
  getAppVersion: async () => '',
  getOsInfo: async () => ({ type: '', platform: '', arch: '', release: '' }),
  setIsAppLoaded: () => false,
  closeApp: () => {},
  minimizeApp: () => {},
  setTrayIcon: () => {},
  ipcRenderer: {
    send: () => {},
    on: () => () => {},
    invoke: async () => {},
    removeListener: () => {},
  },
  store: {
    store: async () => ({}),
    get: async () => {},
    set: async () => {},
    delete: async () => {},
    clear: async () => {},
  },
  saveLogs: async () => ({ success: false }),
  saveLogsForSupport: async () => ({ success: false }),
  cleanupSupportLogs: async () => {},
  readFile: async () => ({ success: false }),
  openPath: () => {},
  onRampWindow: {
    show: () => {},
    transactionSuccess: () => {},
  },
  web3AuthWindow: {
    show: () => {},
    close: () => {},
    authSuccess: () => {},
  },
  web3AuthSwapOwnerWindow: {
    show: () => {},
    close: () => {},
    swapSuccess: () => {},
    swapFailure: () => {},
  },
  termsAndConditionsWindow: {
    show: () => {},
    close: () => {},
  },
  agentUi: {
    setBounds: async () => {},
    close: async () => {},
  },
  logEvent: () => {},
  nextLogError: () => {},
  wakeLock: {
    start: async () => {},
    stop: async () => {},
  },
  connect: {
    startSession: async () => ({ reachable: false }),
    getSettings: async () => ({ reachable: false }),
  },
  autoUpdater: {
    checkForUpdates: async () => {},
    downloadUpdate: async () => {},
    cancelDownload: () => {},
    quitAndInstall: async () => {},
    onUpdateAvailable: () => () => {},
    onDownloadProgress: () => () => {},
    onUpdateDownloaded: () => () => {},
    onUpdateError: () => () => {},
    onUpdateNotAvailable: () => () => {},
  },
});

export const ElectronApiProvider = ({ children }: PropsWithChildren) => {
  // Stabilize ipcRenderer so consumers with useEffect([…, ipcRenderer]) don't
  // fire spurious cleanup→body cycles on every parent re-render (e.g.
  // useWakeLock would flap wake-lock-stop → wake-lock-start each render).
  const ipcRenderer = useMemo<ElectronApiContextProps['ipcRenderer']>(
    () => ({
      send: getElectronApiFunction('ipcRenderer.send'),
      on: getElectronApiFunction('ipcRenderer.on'),
      invoke: getElectronApiFunction('ipcRenderer.invoke'),
      removeListener: getElectronApiFunction('ipcRenderer.removeListener'),
    }),
    [],
  );

  // Same stability rationale as ipcRenderer above — keeps useWakeLock's
  // effect from flapping on parent re-renders.
  const wakeLock = useMemo<ElectronApiContextProps['wakeLock']>(
    () => ({
      start: getElectronApiFunction('wakeLock.start', true),
      stop: getElectronApiFunction('wakeLock.stop', true),
    }),
    [],
  );

  // Stabilized for the same reason: useConnectSession keys a React Query on it.
  const connect = useMemo<ElectronApiContextProps['connect']>(
    () => ({
      startSession: getElectronApiFunction('connect.startSession', true),
      getSettings: getElectronApiFunction('connect.getSettings', true),
    }),
    [],
  );

  // Stable identity: AgentUiView's effect depends on it.
  const agentUi = useMemo<ElectronApiContextProps['agentUi']>(
    () => ({
      setBounds: getElectronApiFunction('agentUi.setBounds', true),
      close: getElectronApiFunction('agentUi.close', true),
    }),
    [],
  );

  // Stabilize autoUpdater so consumers with useEffect([autoUpdater]) don't
  // tear down and re-register IPC listeners on every parent render
  // (UpdateAvailableModal would otherwise drop progress events mid-download).
  const autoUpdater = useMemo<ElectronApiContextProps['autoUpdater']>(
    () => ({
      checkForUpdates: getElectronApiFunction(
        'autoUpdater.checkForUpdates',
        true,
      ),
      downloadUpdate: getElectronApiFunction(
        'autoUpdater.downloadUpdate',
        true,
      ),
      cancelDownload: getElectronApiFunction(
        'autoUpdater.cancelDownload',
        true,
      ),
      quitAndInstall: getElectronApiFunction(
        'autoUpdater.quitAndInstall',
        true,
      ),
      onUpdateAvailable: getElectronApiFunction(
        'autoUpdater.onUpdateAvailable',
        true,
      ),
      onDownloadProgress: getElectronApiFunction(
        'autoUpdater.onDownloadProgress',
        true,
      ),
      onUpdateDownloaded: getElectronApiFunction(
        'autoUpdater.onUpdateDownloaded',
        true,
      ),
      onUpdateError: getElectronApiFunction('autoUpdater.onUpdateError', true),
      onUpdateNotAvailable: getElectronApiFunction(
        'autoUpdater.onUpdateNotAvailable',
        true,
      ),
    }),
    [],
  );

  return (
    <ElectronApiContext.Provider
      value={{
        getAppVersion: getElectronApiFunction('getAppVersion'),
        getOsInfo: getElectronApiFunction('getOsInfo'),
        setIsAppLoaded: getElectronApiFunction('setIsAppLoaded'),
        closeApp: getElectronApiFunction('closeApp'),
        minimizeApp: getElectronApiFunction('minimizeApp'),
        setTrayIcon: getElectronApiFunction('setTrayIcon'),
        ipcRenderer,
        store: {
          store: getElectronApiFunction('store.store'),
          // NOTE: store.get reads from the Electron store only (OS app-data).
          // Backend-bound keys (agent settings, autoRun, etc.) are NOT available
          // here — use useStore() for pearl store data instead.
          get: getElectronApiFunction('store.get'),
          set: (key: string, value: unknown) => {
            if (ELECTRON_NATIVE_KEYS.has(key.split('.')[0])) {
              const fn = getElectronApiFunction('store.set') as unknown as (
                k: string,
                v: unknown,
              ) => Promise<void>;
              return fn(key, value);
            }
            // Backend-bound key: persist to .operate/pearl_store.json and update React state.
            emitPearlStoreSet(key, value);
            // Claim the key before issuing the write, so a rejection that
            // arrives after a newer mutation can tell it has been superseded.
            const seq = beginWrite(key);
            // Two-callback form, not .then().catch() — the success path must
            // not be able to fall into the enqueue path. Both paths return the
            // queue write, so awaiting store.set awaits queue durability.
            return sendOnceStoreLoaded(key, () =>
              StoreService.setStoreKey(key, value),
            ).then(
              () => dropQueuedWritesFor(key),
              (error) => {
                logStoreEvent(`Failed to persist key '${key}': ${error}`);
                console.error(`Failed to persist store key '${key}':`, error);
                return enqueueFailedWrite(key, value, seq);
              },
            );
          },
          delete: (key: string) => {
            if (ELECTRON_NATIVE_KEYS.has(key.split('.')[0])) {
              const fn = getElectronApiFunction('store.delete') as unknown as (
                k: string,
              ) => Promise<void>;
              return fn(key);
            }
            // Backend-bound key: remove from .operate/pearl_store.json and update React state.
            emitPearlStoreDelete(key);
            // Claim the key so an earlier set that rejects late cannot queue —
            // replaying it would resurrect a key the user has just deleted.
            const seq = beginWrite(key);
            return sendOnceStoreLoaded(key, () =>
              StoreService.deleteStoreKey(key),
            ).then(
              // A queued write for a key the user has since deleted must not be
              // replayed — that would resurrect the value on the next launch.
              () => dropQueuedWritesFor(key),
              (error) => {
                logStoreEvent(`Failed to delete key '${key}': ${error}`);
                console.error(`Failed to delete store key '${key}':`, error);
                return enqueueFailedDelete(key, seq);
              },
            );
          },
          clear: () => {
            // Drop queued writes up front, and stop any startup flush still
            // replaying: store-clear wipes the persisted queue, so anything
            // left in memory would be re-persisted by the next failed write.
            abortPendingWriteFlush();

            // Then let the flush settle before deleting. Aborting stops the
            // remaining entries, but a write already sent has to land first —
            // otherwise it arrives after the delete and restores the key.
            return awaitPendingWriteFlush()
              .then(() => {
                // Clear Electron-native keys via IPC.
                const clearFn = getElectronApiFunction(
                  'store.clear',
                ) as unknown as () => Promise<void>;
                // Clear backend-bound keys from pearl_store.json.
                const backendDeletes = BACKEND_BOUND_KEYS.map((key) => {
                  emitPearlStoreDelete(key);
                  return StoreService.deleteStoreKey(key);
                });
                return Promise.all([clearFn(), ...backendDeletes]);
              })
              .then(() => {})
              .catch((error) => {
                logStoreEvent(`Failed to clear store: ${error}`);
                console.error('Failed to clear store:', error);
              });
          },
        },
        showNotification: getElectronApiFunction('showNotification'),
        saveLogs: getElectronApiFunction('saveLogs'),
        saveLogsForSupport: getElectronApiFunction('saveLogsForSupport'),
        cleanupSupportLogs: getElectronApiFunction('cleanupSupportLogs'),
        readFile: getElectronApiFunction('readFile'),
        openPath: getElectronApiFunction('openPath'),
        onRampWindow: {
          show: getElectronApiFunction('onRampWindow.show'),
          close: getElectronApiFunction('onRampWindow.close'),
          transactionSuccess: getElectronApiFunction(
            'onRampWindow.transactionSuccess',
          ),
          transactionFailure: getElectronApiFunction(
            'onRampWindow.transactionFailure',
          ),
        },
        web3AuthWindow: {
          show: getElectronApiFunction('web3AuthWindow.show'),
          close: getElectronApiFunction('web3AuthWindow.close'),
          authSuccess: getElectronApiFunction('web3AuthWindow.authSuccess'),
        },
        web3AuthSwapOwnerWindow: {
          show: getElectronApiFunction('web3AuthSwapOwnerWindow.show'),
          close: getElectronApiFunction('web3AuthSwapOwnerWindow.close'),
          swapSuccess: getElectronApiFunction(
            'web3AuthSwapOwnerWindow.swapSuccess',
          ),
          swapFailure: getElectronApiFunction(
            'web3AuthSwapOwnerWindow.swapFailure',
          ),
        },
        termsAndConditionsWindow: {
          show: getElectronApiFunction('termsAndConditionsWindow.show'),
        },
        logEvent: getElectronApiFunction('logEvent'),
        nextLogError: getElectronApiFunction('nextLogError'),
        agentUi,
        wakeLock,
        connect,
        autoUpdater,
      }}
    >
      {children}
    </ElectronApiContext.Provider>
  );
};
