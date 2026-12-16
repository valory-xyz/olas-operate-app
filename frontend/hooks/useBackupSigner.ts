import { useEffect, useState } from 'react';

import { SETUP_SCREEN } from '@/constants';
import { Address } from '@/types/Address';
import { toLinkedBackupOwner } from '@/utils/backupWallet';

import {
  BACKUP_OWNER_STATUS_READ_STATE,
  getBackupOwnerStatusErrorReason,
  getBackupOwnerStatusReadState,
  getSafeOwnersReadErrorReason,
  getWalletsReadErrorReason,
  useBackupOwnerStatus,
} from './useBackupOwnerStatus';
import { useElectronApi } from './useElectronApi';
import { useMultisigs } from './useMultisig';
import { useServices } from './useServices';
import { useSetup } from './useSetup';
import { useStore } from './useStore';
import { useMasterWalletContext } from './useWallet';
import { useWeb3AuthStatus } from './useWeb3AuthStatus';

export type BackupSignerState =
  /** Not decided yet: don't route or create a Safe on it. */
  | { state: 'pending' }
  /** A read the decision depends on has never succeeded; it is refetched. */
  | { state: 'error'; reason: string }
  /** Nothing usable: the user must pick a new backup wallet. */
  | { state: 'needsNewBackup' }
  | { state: 'ready'; backupSignerAddress?: Address };

export type ReadyBackupSigner = Extract<BackupSignerState, { state: 'ready' }>;

/**
 * The onboarding backup signer. The linked backup wallet wins whenever one is set. While Web3Auth is off, a stored Google/Apple pick is ignored
 * in favour of the on-chain backup owner; with no Pearl Safe yet, a new backup is needed.
 *
 * Routing (the default) needs only that: otherwise it reads the signer live and never waits
 * on the Safe owners. `forSafeCreation` also waits for the wallets and, when the agent's home
 * chain has no Safe yet (so one will be created), for the owners before any on-chain fallback,
 * so a Safe is never created on a value that is still loading.
 */
export const useBackupSignerState = ({
  forSafeCreation = false,
}: { forSafeCreation?: boolean } = {}): BackupSignerState => {
  const { backupSigner } = useSetup();
  const { storeState } = useStore();
  const {
    masterWallets,
    masterSafes,
    getMasterSafeOf,
    isError: isWalletsError,
    error: walletsError,
  } = useMasterWalletContext();
  const {
    allBackupAddresses,
    masterSafesOwners,
    masterSafesOwnersIsError,
    masterSafesOwnersError,
  } = useMultisigs(masterSafes);
  const { status } = useWeb3AuthStatus();
  const { selectedAgentConfig } = useServices();
  const {
    backupOwnerStatus,
    isLoading: isBackupOwnerStatusLoading,
    isError: isBackupOwnerStatusError,
    error: backupOwnerStatusError,
  } = useBackupOwnerStatus();

  const linkedBackupAddress = toLinkedBackupOwner(backupOwnerStatus);
  if (linkedBackupAddress) {
    return { state: 'ready', backupSignerAddress: linkedBackupAddress };
  }
  if (isBackupOwnerStatusLoading) return { state: 'pending' };
  // A new Safe is only created once the linked status is known.
  if (forSafeCreation) {
    const readState = getBackupOwnerStatusReadState(
      backupOwnerStatus,
      isBackupOwnerStatusError,
    );
    if (readState === BACKUP_OWNER_STATUS_READ_STATE.Failed) {
      return {
        state: 'error',
        reason: getBackupOwnerStatusErrorReason(backupOwnerStatusError),
      };
    }
    // A disabled query (e.g. offline) has not ruled out a linked wallet either.
    if (readState === BACKUP_OWNER_STATUS_READ_STATE.Unknown) {
      return { state: 'pending' };
    }
  }

  // Read the pick from the store too: the setup context restores it without a re-render.
  if (storeState === undefined) return { state: 'pending' };
  const pick = backupSigner ?? storeState.lastProvidedBackupWallet;
  const onChainBackupAddress = allBackupAddresses[0] as Address | undefined;
  const hasMasterSafe = !!masterSafes?.length;
  const createsSafe =
    forSafeCreation && !getMasterSafeOf?.(selectedAgentConfig.evmHomeChainId);

  // `null` means settled. Wallet data first, not `isError`: a failed poll keeps the
  // wallets read before, and a failed first read must not pass for "no Safe".
  const walletsUnsettled = (): BackupSignerState | null => {
    if (masterWallets !== undefined) return null;
    if (!isWalletsError) return { state: 'pending' };
    return { state: 'error', reason: getWalletsReadErrorReason(walletsError) };
  };
  // Owner data first, likewise: a failed refresh keeps the owners it read before.
  const ownersUnsettled = (): BackupSignerState | null => {
    if (!createsSafe || !hasMasterSafe || masterSafesOwners !== undefined) {
      return null;
    }
    if (!masterSafesOwnersIsError) return { state: 'pending' };
    return {
      state: 'error',
      reason: getSafeOwnersReadErrorReason(masterSafesOwnersError),
    };
  };

  if (pick?.type !== 'web3auth' || status === 'enabled') {
    if (pick?.address) {
      return { state: 'ready', backupSignerAddress: pick.address as Address };
    }
    if (forSafeCreation) {
      const unsettled = walletsUnsettled() ?? ownersUnsettled();
      if (unsettled) return unsettled;
      if (createsSafe && !onChainBackupAddress) {
        return { state: 'needsNewBackup' };
      }
    }
    return { state: 'ready', backupSignerAddress: onChainBackupAddress };
  }

  if (status === 'loading') return { state: 'pending' };
  const wallets = walletsUnsettled();
  if (wallets) return wallets;
  if (!hasMasterSafe) return { state: 'needsNewBackup' };

  const owners = ownersUnsettled();
  if (owners) return owners;
  // A Safe exists: routing goes on, as Settings' Add/Update covers a missing backup owner.
  // A new Safe, though, must not be created without one.
  if (createsSafe && !onChainBackupAddress) return { state: 'needsNewBackup' };
  return { state: 'ready', backupSignerAddress: onChainBackupAddress };
};

/**
 * Logs an unreadable backup signer to Pearl's logs once per failure reason, not per poll:
 * the user is stuck (at login or on a setup screen) until it clears. `null` when not failing.
 */
export const useLogBackupSignerError = (
  errorReason: string | null,
  where: string,
) => {
  const { logEvent } = useElectronApi();
  useEffect(() => {
    if (errorReason !== null) {
      logEvent?.(`Backup signer unavailable ${where}: ${errorReason}`);
    }
  }, [errorReason, where, logEvent]);
};

/**
 * For onboarding screens that lead to Pearl Safe creation (use it through `BackupSignerGate`):
 * waits for a settled backup signer and sends a user who needs a new one back to the backup
 * wallet step. The first ready decision — including its address — is kept for the screen's
 * lifetime, so a later status refetch never pulls the user out of a run in progress or
 * changes the Safe's backup owner.
 */
export const useBackupSignerGuard = () => {
  const { goto } = useSetup();
  const signer = useBackupSignerState({ forSafeCreation: true });
  const [latched, setLatched] = useState<ReadyBackupSigner | null>(
    signer.state === 'ready' ? signer : null,
  );

  useEffect(() => {
    if (!latched && signer.state === 'ready') setLatched(signer);
  }, [latched, signer]);

  useEffect(() => {
    if (!latched && signer.state === 'needsNewBackup') {
      goto(SETUP_SCREEN.SetupBackupSigner);
    }
  }, [latched, signer.state, goto]);

  const latchedSigner = latched ?? (signer.state === 'ready' ? signer : null);
  const errorReason =
    !latchedSigner && signer.state === 'error' ? signer.reason : null;
  useLogBackupSignerError(errorReason, 'during setup');

  return { latchedSigner, isBackupSignerError: errorReason !== null };
};
