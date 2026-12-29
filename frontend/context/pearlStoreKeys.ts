import type { ElectronStore, PearlStore } from '@/types/ElectronApi';

/** Electron store keys copied into log exports. */
export const EXPORTED_ELECTRON_STORE_KEYS: readonly Exclude<
  keyof ElectronStore,
  'lastSupportEmail'
>[] = [
  'environmentName',
  'knownVersion',
  'updateAvailableKnownVersion',
  'pearlStoreMigrationComplete',
  'pearlStoreAutoRunRepaired',
  'pendingStoreWrites',
  'firstAppOpenedAt',
  'pendingUpdateInstall',
];

/**
 * Keys that remain in the Electron store (OS app-data).
 * All other keys are backend-bound (persisted in .operate/pearl_store.json).
 */
export const ELECTRON_NATIVE_KEYS: Set<string> = new Set([
  ...EXPORTED_ELECTRON_STORE_KEYS,
  'lastSupportEmail',
]);

/**
 * Keys persisted in the backend pearl store (.operate/pearl_store.json).
 * Used for one-time migration from Electron store and for store.clear().
 */
export const BACKEND_BOUND_KEYS: (keyof PearlStore)[] = [
  'trader',
  'memeooorr',
  'modius',
  'optimus',
  'basius',
  'pett_ai',
  'polymarket_trader',
  'connect',
  'firstStakingRewardAchieved',
  'firstStakingRewardAgentType',
  'lastSelectedServiceConfigId',
  'lastSelectedAgentType',
  'archivedAgents',
  'archivedInstances',
  'lastProvidedBackupWallet',
  'autoRun',
  'recoveryPhraseBackedUp',
  'keepDeviceAwake',
  'onboardingSurvey',
  'retiredStakingProgramIdByServiceConfigId',
  'connectStakingAnnouncementSeen',
  'legacyTabWelcome',
];
