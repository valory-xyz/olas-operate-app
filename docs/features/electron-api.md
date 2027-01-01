# Electron API & Persistent Store

## Overview

The frontend (React/Next.js) communicates with the Electron main process through IPC channels exposed via `contextBridge`. This is the foundation layer — almost every feature depends on it for notifications, logging, store persistence, tray control, and window management.

```
React Components
    ↓
useElectronApi() → ElectronApiProvider (React Context)
useStore()       → StoreProvider (React Context)
    ↓
window.electronAPI (contextBridge from preload.js)
    ↓  IPC channels
Electron Main Process
    ↓
electron-store, BrowserWindow, Tray, etc.
```

## Source of truth

- `electron/preload.js` — defines `window.electronAPI` via `contextBridge` (the actual IPC bindings)
- `frontend/context/ElectronApiProvider.tsx` — React context type (`ElectronApiContextProps`) and provider that wraps `window.electronAPI`
- `frontend/hooks/useElectronApi.ts` — hook to consume the Electron API context
- `electron/store.js` — Electron store schema, defaults, and IPC handlers
- `frontend/context/StoreProvider.tsx` — reactive store wrapper
- `frontend/hooks/useStore.ts` — hook to consume store state

## Contract / schema

### Electron API

The context type `ElectronApiContextProps` (in `ElectronApiProvider.tsx`) defines every method the frontend expects. All properties are optional (`?`) at the type level, but the provider resolves each one from `window.electronAPI` at render time and throws if any is missing.

Two IPC patterns are used:
- `send` — fire-and-forget, no response (e.g., `ipcRenderer.send`)
- `invoke` — request-response, returns a Promise (e.g., `store.get`, `saveLogs`)

`ipcRenderer` is also exposed for custom channels.

### Persistent Store

`electron/store.js` defines only the Electron-native keys (types and defaults); `PearlStore` in `frontend/types/ElectronApi.ts` types the others, per-agent settings included. The frontend accesses both through two layers:

**Layer 1 — Direct store operations** (via `ElectronApiProvider`):

Access via `useElectronApi().store` — provides `store()` (full snapshot), `get(key)`, `set(key, value)`, `delete(key)`, `clear()`. All are Promise-based. Electron-native keys invoke an IPC handler (`store-get`, `store-set`, `store-delete`, `store-clear`) on the main process; `set` and `delete` of a backend-bound key go to the middleware, and `clear` also deletes every backend-bound key there.

**Layer 2 — Reactive store state** (via `StoreProvider`):

`storeState` holds the backend-bound keys, which live in `pearl_store.json` and are read and written through the middleware (`StoreService`). See *StoreProvider initialization* and *Store change flow* below.

## Runtime behavior

### ElectronApiProvider

On render, the provider calls `getElectronApiFunction(name)` for **every** method in its value object. This function:
1. Returns `undefined` during SSR (`typeof window === 'undefined'`)
2. Uses `lodash.get` to resolve `window.electronAPI.{name}` (supports dot paths like `store.get`, `ipcRenderer.send`)
3. Throws if the resolved value is falsy or not a function

The context default value (used when no provider is mounted) contains no-op stubs for every method, so consumers outside the provider tree get silent no-ops rather than crashes.

### Store change flow

```
Component calls store.set('lastSelectedServiceConfigId', id)
  → StoreProvider updates storeState at once (pearlStoreEventBus), or once it has loaded
  → StoreService.setStoreKey writes it to the middleware, once the store has loaded
  → a write that fails is queued in electron-store and replayed at the next start
```

Electron-native keys (`ELECTRON_NATIVE_KEYS`) go to `electron-store` over IPC instead, and aren't part of `storeState`.

### StoreProvider initialization

On mount, `StoreProvider` reads the store with `GET /store`, replays the writes an earlier session queued, and reads it again if any of them landed. It tries for 30 seconds (`retryFor`). Once the store has loaded, `storeState` is set and the writes that waited are sent in order; otherwise `isStoreFailed` is `true`, and those writes are dropped and their keys logged.

## Failure / guard behavior

| Condition | Behavior |
|---|---|
| SSR (`typeof window === 'undefined'`) | `getElectronApiFunction` returns `undefined` — all context values are `undefined` |
| `window.electronAPI` is missing entirely | Throws `"Function {name} not found in window.electronAPI"` for the first method resolved |
| `window.electronAPI` is partial (e.g., has `closeApp` but not `saveLogs`) | Throws for every missing method — a partial mock is not enough |
| A property exists on `window.electronAPI` but is not a function | Throws `"Function {name} not found in window.electronAPI"` |
| The Pearl store can't be loaded at start | Retried for 30 seconds, then `isStoreFailed` is `true`, `storeState` stays `undefined`, and a late answer no longer replays queued writes |
| A backend-bound key is written before the store has loaded | The write waits for the load (`sendOnceStoreLoaded`) and its key is logged, so an unreadable store is never overwritten; once loading has been given up, the write is dropped and its key logged |
| The queue of failed writes can't be saved | Its keys are logged, and the next successful write of any backend-bound key saves the queue again, so an old value isn't replayed over a newer one |
| No `ElectronApiProvider` in tree | Consumers get the context default (no-op stubs), not `undefined` |

## Test-relevant notes

- **Mocking `window.electronAPI`:** Tests for `ElectronApiProvider` must provide a **complete** `window.electronAPI` object with every method the provider resolves. Missing any single method will throw. See the provider's value object in `ElectronApiProvider.tsx` for the full list of dot-paths resolved.
- **Mocking for consumers:** Tests for hooks/components that call `useElectronApi()` should mock `ElectronApiProvider` or the context directly — they don't need a real `window.electronAPI`.
- **StoreProvider** depends on `ElectronApiContext` directly (not via the hook) — it calls `useContext(ElectronApiContext)`.
- **Used by:** Almost everything — notifications, tray icon, store persistence, logging, support, window management. Refer to `ElectronApiProvider.tsx` for the full consumer list.
