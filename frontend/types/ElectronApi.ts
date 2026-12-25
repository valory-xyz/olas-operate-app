import { AgentMap, AgentType, StakingProgramId } from '@/constants';

import { BackupWalletType } from './BackupWallet';
import { Nullable } from './Util';

/**
 * Post-setup questionnaire state (OPE-1899). Backend-bound so "shown once, ever" follows the
 * account across machines.
 */
export type OnboardingSurveyState = {
  /** Tri-state: `true`/`false` once classified, `undefined` until then (treated as unavailable). */
  timingUnavailable?: boolean;
  /** ISO timestamp of the first open. Absent means "never shown". */
  firstShownAt?: string;
  /** The agent whose success fired the trigger. */
  agentType?: AgentType;
  dismissed?: boolean;
  completed?: boolean;
};

/** The Profile area's rectangle in window coordinates, or `null` to hide the agent UI. */
export type AgentUiBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
} | null;

type AgentSettings = {
  isInitialFunded: boolean | Record<string, boolean>;
  /** @deprecated Preserved during migration from boolean → per-service record. */
  isInitialFundedLegacy?: boolean;
  firstRunCompleted?: Record<string, boolean>;
};

/**
 * Backend-sourced persistent store shape, backed by .operate/pearl_store.json.
 * This travels with the .operate folder, surviving machine migrations.
 */
export type PearlStore = {
  // First time user settings
  firstStakingRewardAchieved?: boolean;
  /** The agent that earned the first staking reward, written with the flag above. */
  firstStakingRewardAgentType?: AgentType;
  /** Set once the "Staking for Connect agents" announcement was answered. */
  connectStakingAnnouncementSeen?: boolean;

  /** @deprecated Use `lastSelectedServiceConfigId` instead. Kept for one-time migration only. */
  lastSelectedAgentType?: AgentType;
  lastSelectedServiceConfigId?: string;

  // Each agent has its own settings
  [AgentMap.PredictTrader]?: AgentSettings;
  [AgentMap.AgentsFun]?: AgentSettings;
  [AgentMap.Modius]?: AgentSettings;
  [AgentMap.Optimus]?: AgentSettings;
  [AgentMap.Basius]?: AgentSettings;
  [AgentMap.PettAi]?: AgentSettings;
  [AgentMap.Polystrat]?: AgentSettings;
  [AgentMap.Connect]?: AgentSettings;

  autoRun?: {
    enabled?: boolean;
    /**
     * Legacy inclusion list, keyed by AgentType.
     * @deprecated Use `includedAgentInstances` instead.
     */
    includedAgents?: { agentType: AgentType; order: number }[];
    /** Instances included in auto-run rotation, keyed by serviceConfigId. */
    includedAgentInstances?: { serviceConfigId: string; order: number }[];
    isInitialized?: boolean;
    /**
     * Legacy exclusion list, keyed by AgentType.
     * @deprecated Use `userExcludedAgentInstances` instead.
     */
    userExcludedAgents?: AgentType[];
    /** Instances explicitly excluded from auto-run by the user, keyed by serviceConfigId. */
    userExcludedAgentInstances?: string[];
    /**
     * Set once the Connect instances that predate Connect's Auto-run support
     * have been added to `userExcludedAgentInstances`.
     */
    connectAutoRunMigrated?: boolean;
  };

  lastProvidedBackupWallet?: {
    address: Nullable<string>;
    type: BackupWalletType;
  };

  /** @deprecated Use `archivedInstances` instead. Kept for one-time migration. */
  archivedAgents?: AgentType[];
  /** serviceConfigIds of archived instances (hidden from sidebar, restorable). */
  archivedInstances?: string[];

  /** Each withdrawal-only service's retired program, for the alert title. */
  retiredStakingProgramIdByServiceConfigId?: Record<string, StakingProgramId>;

  recoveryPhraseBackedUp?: boolean;

  /** When true (and auto-run is enabled), prevents the OS from sleeping. */
  keepDeviceAwake?: boolean;

  onboardingSurvey?: OnboardingSurveyState;
};

/**
 * Electron-native store shape — lives in the OS app-data directory.
 * Only fields that are genuinely Electron-specific belong here.
 */
export type ElectronStore = {
  environmentName?: string;
  knownVersion?: string;
  /** Stores the latest app version for which the "update available" modal was dismissed. */
  updateAvailableKnownVersion?: string;
  /** True once the Electron store's backend-bound keys were copied to the Pearl store. */
  pearlStoreMigrationComplete?: boolean;
  /** True once the one-time `autoRun.enabled` repair was checked. */
  pearlStoreAutoRunRepaired?: boolean;
  /** Failed Pearl store writes, retried on the next launch; entries without `op` are sets. */
  pendingStoreWrites?: {
    key: string;
    op?: 'set' | 'delete';
    value?: unknown;
  }[];
  /**
   * ISO timestamp of the very first app launch, written once by the main process.
   *
   * Electron-native rather than backend-bound because it is recorded before an account — and so
   * before `.operate/pearl_store.json` — exists. The cost is that it does not follow the user to
   * a new machine; the survey contract already carries a `null` path for exactly that gap.
   */
  firstAppOpenedAt?: string;
  pendingUpdateInstall?: {
    targetVersion: string;
    fromVersion: string;
    requestedAt: string;
  };
  /** Address of the last support request that was sent; never exported. */
  lastSupportEmail?: string;
};

export type OsInfo = {
  type: string;
  platform: string;
  arch: string;
  release: string;
};

export type ElectronTrayIconStatus =
  | 'low-gas'
  | 'running'
  | 'paused'
  | 'logged-out';
