import {
  BACKUP_WALLET_CHECK_FAILED_MESSAGE,
  EvmChainId,
  MasterEoa,
  MasterSafe,
} from '@/constants';
import { MultisigOwners } from '@/hooks/useMultisig';
import { Address } from '@/types';

import { areAddressesEqual } from './address';

export const BACKUP_SIGNER_STATUS = {
  Ready: 'ready',
  HasSafe: 'has_safe',
  Loading: 'loading',
  MissingBackupSigner: 'missing_backup_signer',
  MultipleBackupSigners: 'multiple_backup_signers',
  /** The linked backup wallet could not be read: retry, nothing to change. */
  LinkedWalletUnreadable: 'linked_wallet_unreadable',
} as const;

export type BackupSignerStatus =
  (typeof BACKUP_SIGNER_STATUS)[keyof typeof BACKUP_SIGNER_STATUS];

/** The statuses that stop a new Safe being created. */
export type BlockingBackupSignerStatus = Exclude<
  BackupSignerStatus,
  typeof BACKUP_SIGNER_STATUS.Ready | typeof BACKUP_SIGNER_STATUS.HasSafe
>;

type BackupSignerResolution =
  | { status: typeof BACKUP_SIGNER_STATUS.Ready; backupOwner: Address }
  | {
      status: Exclude<BackupSignerStatus, typeof BACKUP_SIGNER_STATUS.Ready>;
    };

type SafeEligibilityInput = {
  chainId: EvmChainId;
  masterSafes?: MasterSafe[];
  masterSafesOwners?: MultisigOwners[];
  masterEoa?: MasterEoa;
  /** A new Safe takes it before any on-chain owner; `undefined` while unknown. */
  linkedBackupOwner?: Address | null;
  linkedBackupOwnerReadFailed?: boolean;
};

/**
 * Resolves whether a safe exists for the chain and, if not,
 * whether we can create one with a single backup owner.
 */
const resolveBackupSignerForChain = ({
  chainId,
  masterSafes,
  masterSafesOwners,
  masterEoa,
  linkedBackupOwner,
  linkedBackupOwnerReadFailed,
}: SafeEligibilityInput): BackupSignerResolution => {
  if (!masterSafes) return { status: BACKUP_SIGNER_STATUS.Loading };

  // 1. If there's already a safe for the selected chain, we're good to go.
  const selectedChainHasMasterSafe = masterSafes.some(
    ({ evmChainId }) => evmChainId === chainId,
  );
  if (selectedChainHasMasterSafe) {
    return { status: BACKUP_SIGNER_STATUS.HasSafe };
  }

  if (linkedBackupOwnerReadFailed) {
    return { status: BACKUP_SIGNER_STATUS.LinkedWalletUnreadable };
  }
  if (linkedBackupOwner === undefined) {
    return { status: BACKUP_SIGNER_STATUS.Loading };
  }
  if (linkedBackupOwner) {
    return {
      status: BACKUP_SIGNER_STATUS.Ready,
      backupOwner: linkedBackupOwner,
    };
  }

  // With no Safes there are no owners to read.
  const safesOwners = masterSafes.length ? masterSafesOwners : [];
  if (!safesOwners) return { status: BACKUP_SIGNER_STATUS.Loading };

  // Otherwise, we need to find a backup signer that can be used to create a safe.
  const otherChainOwners = new Set(
    safesOwners
      .filter(({ evmChainId }) => evmChainId !== chainId)
      .map((safe) => safe.owners)
      .flat(),
  );

  // 2. remove master eoa from the set, to find backup signers
  if (masterEoa) {
    otherChainOwners.delete(masterEoa.address);
  }

  // 3. if there are no signers, the user needs to add a backup signer
  if (otherChainOwners.size <= 0) {
    return { status: BACKUP_SIGNER_STATUS.MissingBackupSigner };
  }

  if (otherChainOwners.size !== 1) {
    return { status: BACKUP_SIGNER_STATUS.MultipleBackupSigners };
  }

  // 4. otherwise, create a new safe with the same signer
  return {
    status: BACKUP_SIGNER_STATUS.Ready,
    backupOwner: [...otherChainOwners][0],
  };
};

type SafeEligibility =
  | {
      status: typeof BACKUP_SIGNER_STATUS.HasSafe;
      canProceed: true;
      shouldCreateSafe: false;
    }
  | {
      status: typeof BACKUP_SIGNER_STATUS.Ready;
      canProceed: true;
      shouldCreateSafe: true;
      backupOwner: Address;
    }
  | {
      status: BlockingBackupSignerStatus;
      canProceed: false;
      shouldCreateSafe: false;
    };

/**
 * Determines whether the user can proceed with the safe creation flow
 * based on their current safe and backup signer configuration.
 */
export const getSafeEligibility = (
  input: SafeEligibilityInput,
): SafeEligibility => {
  const resolution = resolveBackupSignerForChain(input);

  // If the safe already exists, the user can proceed without creating a new safe.
  if (resolution.status === BACKUP_SIGNER_STATUS.HasSafe) {
    return {
      status: resolution.status,
      canProceed: true,
      shouldCreateSafe: false,
    };
  }

  // If the safe doesn't exist but we have a backup signer ready,
  // the user can proceed and we should create a new safe.
  if (resolution.status === BACKUP_SIGNER_STATUS.Ready) {
    return {
      status: resolution.status,
      canProceed: true,
      shouldCreateSafe: true,
      backupOwner: resolution.backupOwner,
    };
  }

  // Otherwise, the user cannot proceed until they resolve their backup signer situation.
  return {
    status: resolution.status,
    canProceed: false,
    shouldCreateSafe: false,
  };
};

export const getSafeEligibilityMessage = (status: BackupSignerStatus) => {
  switch (status) {
    case BACKUP_SIGNER_STATUS.MissingBackupSigner:
      return 'A backup signer is required to create a new safe on the home chain. Please add a backup signer.';
    case BACKUP_SIGNER_STATUS.MultipleBackupSigners:
      return 'The same backup signer address must be used on all chains. Please remove any extra backup signers.';
    case BACKUP_SIGNER_STATUS.LinkedWalletUnreadable:
      return BACKUP_WALLET_CHECK_FAILED_MESSAGE;
    case BACKUP_SIGNER_STATUS.Loading:
    default:
      return 'Safe data is still loading. Please wait a moment and try again.';
  }
};

export const BACKUP_WALLET_LINK_CHECK = {
  Loading: 'loading',
  /** The wallets or the Pearl Safe owners can't be read; linking must wait. */
  Error: 'error',
  /** No Pearl Safe yet, or the wallet is already the only backup owner on every one. */
  Allowed: 'allowed',
  /** Linking would change the backup owner of an existing Pearl Safe, or a Safe has no owner data. */
  ChangesSafe: 'changes_safe',
} as const;

export type BackupWalletLinkCheck =
  (typeof BACKUP_WALLET_LINK_CHECK)[keyof typeof BACKUP_WALLET_LINK_CHECK];

/** Linking sets the backup owner on every Pearl Safe, so it may only confirm what they already have. */
export const getBackupWalletLinkCheck = ({
  address,
  masterSafes,
  masterSafesOwners,
  isWalletsError,
  isOwnersError,
  masterEoa,
}: {
  address: Address;
  masterSafes?: MasterSafe[];
  masterSafesOwners?: MultisigOwners[];
  isWalletsError: boolean;
  isOwnersError: boolean;
  masterEoa?: MasterEoa;
}): BackupWalletLinkCheck => {
  if (!masterSafes) {
    return isWalletsError
      ? BACKUP_WALLET_LINK_CHECK.Error
      : BACKUP_WALLET_LINK_CHECK.Loading;
  }
  if (masterSafes.length === 0) return BACKUP_WALLET_LINK_CHECK.Allowed;
  if (!masterSafesOwners) {
    return isOwnersError
      ? BACKUP_WALLET_LINK_CHECK.Error
      : BACKUP_WALLET_LINK_CHECK.Loading;
  }
  const isOnlyBackupOwner = (safe: MasterSafe) => {
    const owners = masterSafesOwners.find(({ safeAddress }) =>
      areAddressesEqual(safeAddress, safe.address),
    )?.owners;
    if (!owners) return false;
    const backupOwners = owners.filter(
      (owner) => !areAddressesEqual(owner, masterEoa?.address),
    );
    return (
      backupOwners.length === 1 && areAddressesEqual(backupOwners[0], address)
    );
  };
  return masterSafes.every(isOnlyBackupOwner)
    ? BACKUP_WALLET_LINK_CHECK.Allowed
    : BACKUP_WALLET_LINK_CHECK.ChangesSafe;
};
