# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pearl is a cross-platform Electron desktop application for running autonomous agents powered by the OLAS Network. Three main layers:

1. **Electron App** (CommonJS) — `/electron/`
2. **Next.js Frontend** (TypeScript) — `/frontend/`
3. **Python Backend** (uv) — `/operate/`

The frontend is embedded in Electron via Next.js; they communicate with the Python backend through IPC channels and local HTTP.

Owns Pearl's screens, the Electron shell and each agent's service template. Backend logic belongs in `olas-operate-middleware`. New agent-specific behaviour belongs in the agent's repo; Pearl displays what the agent reports.

## Development Commands

**Prerequisites:** Node.js 22.23.4+ (`.nvmrc`), Yarn 1.22+, Python 3.14 (`pyproject.toml`: `>=3.14,<3.15`), uv 0.13.4+.

Common commands (full list in `package.json` scripts):
- `yarn install-deps` — installs all three layers
- `yarn dev` — Electron app with hot reload
- `yarn dev:frontend` — frontend only (port 3000)
- `yarn dev:hardhat` — local Hardhat node
- `yarn test:e2e:electron` — Electron e2e tests (`frontend/tests/electron/e2e/`, needs the root tree's Electron; not part of `yarn test`)
- `yarn test:frontend`, `yarn lint:frontend`, `yarn quality-check:frontend` (lint+typecheck), `yarn typequality-check:frontend` (typecheck only). For autofix, run `cd frontend && yarn lint:fix` — the root `lint:frontend` script doesn't forward `--fix`.
- `yarn build:frontend`, `yarn build:pearl` (full app via `build_pearl.sh`), `yarn download-binaries`

## Architecture Details

### Communication Flow

The application uses a multi-layered communication architecture:

1. **Frontend → Electron**: IPC via `contextBridge` (see `electron/preload.js` — source of truth for the API surface). Broad groupings:
   - Store operations: `electronAPI.store.{store,get,set,delete,clear}`
   - Window controls: `electronAPI.{closeApp,minimizeApp,setTrayIcon,setIsAppLoaded}`
   - Notifications: `electronAPI.showNotification`
   - Logging / support: `electronAPI.{saveLogs,saveLogsForSupport,cleanupSupportLogs,logEvent,nextLogError,readFile,openPath,getAppVersion}`
   - Managed child windows: `electronAPI.{onRampWindow,web3AuthWindow,web3AuthSwapOwnerWindow,termsAndConditionsWindow}` (each window has `show`/`close` + result callbacks)
   - OS wake-lock (keeps device awake during AutoRun): `electronAPI.wakeLock.{start,stop}`
   - Connect agent's local server (proxied through main — that server enables no CORS): `electronAPI.connect.{startSession,getSettings}`
   - In-app auto-updater: `electronAPI.autoUpdater.{checkForUpdates,downloadUpdate,cancelDownload,quitAndInstall,onUpdateAvailable,onDownloadProgress,onUpdateDownloaded,onUpdateError,onUpdateNotAvailable}`
   - Raw IPC escape hatch: `electronAPI.ipcRenderer.{send,on,invoke,removeListener}` — used sparingly; prefer the named APIs.

2. **Electron → Python Backend**: Spawned child process communication
   - Dev: `uv run python -m operate.cli daemon`, started by Electron, which writes the launch config the daemon needs to its stdin (it exits without one). Packaged: PyInstaller executable in `electron/bins/middleware/`.
   - HTTPS over localhost:8765 with a self-signed cert regenerated at `~/.operate/ssl/{cert,key}.pem` on every launch (`electron/utils/localCertificate.js`). The middleware is verified by that `cert.pem`'s SHA-256 fingerprint, in the default session and in the main process's own requests (see `electron/utils/certificate.js`); once it is ready, the main process checks that a request without the token gets 401 and logs an error if not (`checkTokenRequired`), and the main window adds a per-launch token to its middleware requests (`electron/utils/tokenHeader.js`), which the daemon receives on stdin at start-up. Frontend services in `frontend/service/` hit this API directly.
   - 50+ FastAPI endpoints, mostly under `/api/v2/*` for services and `/api/*` for account/wallet/bridge/recovery/store.

3. **Web content isolation** (`electron/windows/`):
   - The agent UI (Profile tab) is a `WebContentsView` in its own persistent session (`AGENT_UI_PARTITION`, `electron/windows/agentUi.js`) that grants no browser permissions and opens no window in-app, drawn over the area `AgentUiView` reports through `electronAPI.agentUi.setBounds` (only the part its scrolling containers show; `null` hides it under Pearl's overlays or when less than 48px of either side shows; `agentUi.close` on unmount). A crashed agent UI is rebuilt at the bounds it was shown at, at most 3 times a minute.
   - Each kind of popup window (on-ramp, Web3Auth, swap-owner, terms) has its own in-memory session, shared by windows of that kind (`POPUP_PARTITIONS` in `electron/constants/index.js`); only the main window's page gets the token header.
   - The child-window routes (`POPUP_ROUTES` in `frontend/constants/pages.ts`) skip the daemon-backed providers: they keep `AppRoot`'s shared wrappers (`ElectronApiProvider`, `QueryClientProvider`, antd's `ConfigProvider`) and add only `OnlineStatusProvider`, `PageStateProvider` and `SetupProvider` (`frontend/pages/_app.tsx`). A component on those pages cannot use another provider, nor call the daemon.
   - Pearl's pages carry a report-only Content-Security-Policy with a per-document nonce, set by `frontend/middleware.ts` (policy in `frontend/utils/contentSecurityPolicy.ts`) and rendered by `frontend/pages/_document.tsx`; violations go to `electron.log`, including those raised before the app mounts. Inline `<script>`/`<style>` tags need that nonce. Every page renders per request (`AppRoot.getInitialProps`) so each document gets its own nonce.

4. **Frontend State Management**:
   - React Context providers in `/frontend/context/` (one provider per folder). Non-exhaustive list of load-bearing providers: `ServicesProvider`, `BalanceProvider`, `StakingContractDetailsProvider`, `StakingProgramProvider`, `MasterWalletProvider`, `PearlWalletProvider`, `RewardProvider`, `SetupProvider`, `SettingsProvider`, `StoreProvider`, `PageStateProvider`, `OnRampProvider`, `OnlineStatusProvider`, `MessageProvider`, `SupportModalProvider`, `ElectronApiProvider`, `AutoRunProvider`, `BalancesAndRefillRequirementsProvider`, `SharedProvider`. Read `frontend/context/` before assuming a provider doesn't exist.
   - Electron-native persistence via `electron-store` (`electron/store.js`) — see Electron Store Schema below. All other state lives in `.operate/pearl_store.json` served by the Python backend.

### Service Templates & Agents

Service configurations live in the `frontend/constants/serviceTemplates/` directory:
- `serviceTemplates.ts` — combined `SERVICE_TEMPLATES` array (plus templates without their own file, e.g. `AGENTS_FUN_COMMON_TEMPLATE`, `PETT_AI_SERVICE_TEMPLATE`)
- `service/` — per-agent template files (`service/babydegen.ts` holds Modius/Optimus; `service/trader.ts` holds PredictTrader/Polystrat)
- `agentUiReleases.ts` — `AGENT_UI_RELEASES` list shown on the Release Notes page
- `index.ts` — barrel; `constants.ts` — shared constants

Each service template has a `hash`, `name`, `description`, and versioning. Agents currently shipped: `PredictTrader`, `Modius`, `Optimus`, `AgentsFun`, `PettAi`, `Polystrat`. Chain-specific config (funding requirements, staking programs, NFTs) is in the template's `configurations` object. See `docs/agent-integration-checklist.md` for full agent-integration flow.

**When modifying service templates:** update `hash` in the correct per-agent file, update `service_version` + `agent_release.repository.version` in the same file, run `scripts/js/check_service_templates.ts`, ensure `isAgentEnabled: true` in `frontend/config/agents.ts`. An agent release of a repository in the middleware's `TRUSTED_AGENT_REPOS` needs no middleware PR; see *Agent Releases* in `docs/agent-integration-checklist.md`.

### Electron Store Schema

`electron/store.js` is now **Electron-native state only** — the schema is deliberately minimal:
- `environmentName` — dev/prod/tenderly environment marker
- `knownVersion` — last app version the user ran (upgrade detection)
- `updateAvailableKnownVersion` — version for which the "update available" modal was dismissed
- `pearlStoreMigrationComplete` — set true once the Electron→`pearl_store.json` migration has run
- `pearlStoreAutoRunRepaired` — set true once the one-shot `autoRun.enabled` repair has been checked
- `lastSupportEmail` — address of the last support request that was sent; fills in the Contact Support form

Which of these keys log exports may hold: *Main log payload* in `docs/features/support-and-logs.md`.

**Everything else — per-agent settings (`trader`, `modius`, `optimus`, `pett_ai`, `memeooorr`, `polystrat`), `autoRun.*`, backup-wallet state, `lastSelectedAgentType`, etc. — lives in `.operate/pearl_store.json`** served by the Python backend, so store contents travel with the user's `.operate/` folder across machines. Legacy keys are still readable via `store.get()` (electron-store tolerates out-of-schema reads) and `StoreProvider` migrates them on first launch.

IPC handles: `store`, `store-get`, `store-set`, `store-delete`, `store-clear`. No `store-changed` broadcast — components observe backend store changes via React Query / providers.

### Python Backend

- `/operate/` is a **thin shim** — `pearl.py` (PyInstaller entry) and `tendermint.py` (Tendermint binary manager). No `__init__.py`; the real backend lives in `olas-operate-middleware`.
- `olas-operate-middleware` is **version-pinned** in `pyproject.toml` (`==0.15.25` on `main` — re-check the pin before relying on this). During rc cycles `.github/workflows/calculate-and-update-version.yml` overrides it with a `[tool.uv.sources]` git entry (`rev = <sha>`), so `dependencies` still shows the last PyPI version while the git revision is what installs; `.github/workflows/bump-mw-pin.yml` removes that entry when it returns to a PyPI pin. The steady-state pin is an exact PyPI release. Every pin bump can change API response shapes — see Backend Contract Types below. Installed source: `.venv/lib/python3.14/site-packages/operate/`.
- Dev entry: `uv run python -m operate.cli daemon`, started by Electron (see above). Packaged: PyInstaller executable in `electron/bins/middleware/`, built from `operate/pearl.py` via `build_pearl.sh`. Includes Tendermint binary for consensus.

### Build Process

- **macOS**: `build_pearl.sh` + `build.js` — ARM64 & x64 via `electron-builder`, notarized.
- **Windows**: `Makefile` (`make build`) + `build-win.js` / `build-win-tenderly.js`.
- **Linux**: `build-linux.js` (first-class target — used in CI).
- PyInstaller creates executables in `electron/bins/middleware/`. `build:frontend` copies `frontend/.next` → `electron/.next` and `frontend/public` → `electron/public`. Test/staging variant: `build.tester.js`.

## Key File Locations

- Main Electron entry: `electron/main.js`
- Electron preload (IPC surface): `electron/preload.js`
- Electron store (native schema): `electron/store.js`
- Electron feature modules (e.g. logs): `electron/features/`
- Electron child windows and views (main-window guards, splash, agent UI view, on-ramp, web3auth, T&C): `electron/windows/`
- Start: the time limit and what a failed start shows (`electron/utils/start.js`, tied to the windows in `electron/utils/pearlStart.js`), and the failure reasons (`electron/utils/startFailure.js`); their texts are in `electron/resources/app-loading.html`
- System tray component: `electron/components/PearlTray.js`
- Frontend entry: `frontend/pages/_app.tsx` and `_document.tsx` (plus `index.tsx`, `onramp.tsx`, `web3auth.tsx`, `web3auth-swap-owner.tsx` — the last three are Electron child-window pages)
- Components: `frontend/components/` — mix of folders and top-level `.tsx` files, grouped into **shared UI** (`ui/`), **page/flow** folders (`SetupPage/`, `MainPage/`, `SelectStakingPage/`, `SettingsPage/`, `UpdateAgentPage/`, `PearlWallet/`, `PearlDeposit/`, `AccountRecovery/`), **agent-specific** (`AgentStaking/`, `AgentWallet/`, `AgentForms/`, `AgentIntroduction/`, plus single-file `AgentLowBalanceAlert.tsx`, `AgentNft.tsx`, `StakingContractCard.tsx`), **flows** (`Bridge/`, `OnRamp/`, `OnRampIframe/`, `Web3AuthIframe/`, `ConfirmSwitch/`, plus `FundPearlWallet.tsx`), **modals/alerts** (`AchievementModal/`, `SupportModal/`, `ErrorBoundary/`), **utilities** (`Layout/`, `Pages/`, `custom-icons/`, plus `ExportLogsButton.tsx`). Grep before creating a new top-level folder or file.
- Domain types: `frontend/types/` (17 files — `Autonolas.ts` is staking/rewards hub; `ElectronApi.ts` defines `PearlStore`)
- Service definitions: `frontend/constants/serviceTemplates/` (directory)
- Agent configs: `frontend/config/agents.ts`
- Chain configs: `frontend/constants/chains.ts`
- Token configs: `frontend/config/tokens.ts`
- Staking programs: `frontend/constants/stakingProgram.ts`
- Feature docs: `docs/features/` (18 files — start here before touching a feature)
- AutoRun internals (hook hierarchy, timing constants, guard refs, start-status codes): `docs/features/autorun.md`
- Multi-instance agents implementation plan (in-flight; migrates selection from `lastSelectedAgentType` → `lastSelectedServiceConfigId` and `isInitialFunded` boolean → per-service map): `docs/features/multi-instance-agents.md`
- Agent integration guide: `docs/agent-integration-checklist.md`
- Dev setup guides: `docs/dev/`
- Frontend test plan: `frontend/tests/TEST_PLAN.md` (phases 0–8 complete; phases 9–10 outstanding)
- Unified CI workflow (backend + frontend lint/typecheck/tests + gitleaks): `.github/workflows/ci.yml`

## Commit Conventions

Conventional commits: `feat(scope):`, `fix(scope):`, `chore(scope):`, `docs(scope):`, `refactor(scope):`, `test(scope):`.

Examples: `feat(trader): add new prediction strategy`, `fix(balance): correct USDC balance calculation`, `chore: bump version to 1.1.9-rc2 [skip release]`.

## Testing Locally

To test with a custom service hash: update the hash in the per-agent file under `frontend/constants/serviceTemplates/` (e.g. `service/babydegen.ts` for Modius/Optimus, `service/trader.ts` for PredictTrader/Polystrat, or `serviceTemplates.ts` for AgentsFun), validate with `scripts/js/check_service_templates.ts`, enable in `frontend/config/agents.ts`, restart dev server.

## Notes

- Self-signed certificates for localhost HTTPS (see `electron/utils/certificate.js`)
- Electron serves the Next build through its own server (`launchNextApp` in `electron/main.js`), rendering each page per request
- Build outputs must be copied from `frontend/.next` to `electron/.next`
- All agents communicate through the Python middleware layer
- Blockchain via ethers.js (v5.8.0)

## Frontend Coding Conventions

**CRITICAL: These are non-negotiable.**

### Workflow

Run `/pre-implementation-check` before writing frontend code. Run `/review-implementation` after each phase. Update tests in the same change as the source file — never defer. For features touching 4+ files, work in phases with `/review-implementation` between them. Run `cd frontend && yarn lint:fix` after every edit; don't accumulate lint errors.

### Fix globally

When you fix an issue in one file, grep every other file you've touched in the same feature for the same pattern. Partial fixes that don't sweep the whole feature leave silent inconsistencies.

**Touched-file ownership.** When you edit an existing file (even one outside your feature scope, e.g. adding `centered` to a pre-existing antd `Modal`), you inherit responsibility for its surrounding patterns. If you spot an unrelated convention violation while editing:
- **Small fix (1–3 lines, no new abstractions):** do it in scope.
- **Refactor (different abstraction, multi-file impact, redesign):** flag it in the PR description as out-of-scope follow-up — silently leaving it tacitly endorses the violation.

### Component imports — use custom wrappers

`frontend/components/ui/` re-exports app-branded wrappers AND composite components. **The barrel at `frontend/components/ui/index.ts` is authoritative — grep it before writing UI.** Always import from `@/components/ui`, never from `antd`, when a wrapper exists.

Direct Ant Design overrides (using the `antd` import for these is a bug):

| Component | Custom wrapper provides |
|-----------|----------------------|
| `Alert` | App color scheme via `.custom-alert--{type}` classes, custom icons |
| `Modal` | Structured layout (`header`/`title`/`description`/`action` props); three sizes; consistent padding/centering |
| `Table` | Custom header/body styling, rounded corners |
| `Collapse` | Custom spacing, expand icon sizing |
| `Divider` | Margin reset, custom border color |
| `Progress` | Border radius for progress bars |
| `Segmented` | `activeIconColored`, `iconOnly` and `flat` props |
| `Steps` | Styled wrapper |

App-specific composites (`SetupCard`, `CardFlex`, `BackButton`, `CopyAddress`, `TokenAmountInput`, `TokenRequirementsTable`, `FinishingSetupModal`, ~20 more) also live in `@/components/ui` — grep the barrel before writing anything new.

Components with no wrapper (`Button`, `Flex`, `Input`, `Form`, `Tag`, `Typography`) come directly from `antd`.

### Colors — Use Constants

**Never hardcode hex colors.** Import `COLOR` from `@/constants`. If a color is missing, add it to `frontend/constants/colors.ts` — never inline.

`COLOR` exports flat brand/neutral constants AND nested semantic groups: `COLOR.TEXT_COLOR.{SUCCESS,WARNING,ERROR}.DEFAULT`, `COLOR.BG.*`, `COLOR.BORDER_COLOR.*`, `COLOR.ICON_COLOR.*`. Prefer the semantic group when expressing intent (success state) over a flat hue alias.

### Styling priority

1. `styled-components` for reusable styled wrappers (transient `$propName` props to avoid DOM leakage)
2. SCSS utility classes from `globals.scss` (`m-0`, `mt-12`, `text-sm`, `text-center`, `flex`, `w-full`, padding/margin/gap/width/height families)
3. Inline `style={{}}` only for truly dynamic one-off values

Never duplicate styles from `@/components/ui` components (don't recreate `SetupCard` as inline objects). Never use inline styles for colors that exist in `COLOR.*`. Never add `borderRadius: 8` when the custom component already handles its own styling.

### Backend Contract Types — Verify Against Installed Source

TypeScript types for backend responses must match what the middleware actually returns, **not what a design doc / scoping spec said**. Implementation drifts (renamed fields, reshaped payloads), and TypeScript's structural typing silently accepts mismatches in fields nobody reads — a ticking bomb.

Before writing or updating a backend-response type:
1. Open installed source at `.venv/lib/python*/site-packages/operate/`.
2. Find the endpoint handler; read the exact `return` / `JSONResponse` body; copy field names character-by-character.
3. If the handler forwards a helper method's return (e.g. `backup_owner_status` in `operate/wallet/master.py`), read that too.

**Re-verify all endpoint shapes on every `olas-operate-middleware` pin bump in `pyproject.toml`.** If a feature depends on an unreleased backend PR, treat scoping audits as history and re-read the installed source after every pin update.

Red flags: response field no component reads; test fixture built from scratch rather than replaying a real backend response; type not checked since the last pin bump.

### Service / Hook / Test patterns

For canonical shapes, **read an existing sibling**: [frontend/service/FundRecovery.ts](frontend/service/FundRecovery.ts) for a service, [frontend/hooks/useFundRecoveryScan.ts](frontend/hooks/useFundRecoveryScan.ts) for a mutation hook. Conventions: services are static objects of fetch-based async methods with text-first error handling; hooks wrap React Query or context access. For test patterns (jest.mock, factories, eslint-disable/enable pairing), see the `write-tests` skill.

### Frontend Coverage Workflow

When adding or reviewing frontend tests, use `frontend/tests/TEST_PLAN.md` as the source of truth for phase scope and read the matching feature doc in `docs/features/` before writing suites.

- Reuse `frontend/tests/helpers/factories.ts` first. Override only the field the case requires — don't restate defaults.
- Local helpers in a suite should be thin wrappers over shared factories, not a second fixture system.
- Split by ownership: providers cover query wiring/polling/refetch/merge; hooks cover derivation; components cover rendering and interaction with mocked hooks/providers.
- **For mutation-driven UIs (`useMutation` / any state that persists across renders): test state *transitions*, not just states.** If the user's retry entrypoint doesn't re-fire `mutateAsync` (e.g. a multi-step modal whose first step opens the second without firing the mutation), expose `mutation.reset` and call it on every dismiss path — otherwise stale error state leaks into the next attempt and re-renders the wrong modal. Always cover the full trigger → error → dismiss → re-trigger sequence with a test that asserts the dismiss path resets state.
- If the same payload shape appears in two suites, promote to `factories.ts` before adding more inline literals.
- For staking/rewards work, use the shared staking factories (`makeStakingContractDetails`, `makeServiceStakingDetails`, `makeRawStakingRewardsInfo`, `makeStakingRewardsInfo`, `makeRewardsHistoryEntry`, `makeRewardsHistoryServiceResponse`).

### Import conventions

- `@/` alias for cross-directory imports: `import { COLOR } from '@/constants'`
- Relative paths within the same directory: `import { SubComponent } from './SubComponent'`
- Barrel exports exist for `@/components/ui`, `@/hooks`, `@/constants`, `@/types`
- Import order (enforced by `simple-import-sort`): external → `@/` aliases → relative

## Code Style

- Never use `// eslint-disable-next-line`. Fix the code instead.

## Plans

- Make plans extremely concise. Sacrifice grammar for concision.
- End each plan with a list of unresolved questions, if any.
