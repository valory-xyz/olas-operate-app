import { useCallback } from 'react';

import { EvmChainId } from '@/constants/chains';
import { useMasterWalletContext } from '@/hooks';
import {
  getLinkedBackupOwnerRead,
  useBackupOwnerStatus,
} from '@/hooks/useBackupOwnerStatus';
import { useMultisigs } from '@/hooks/useMultisig';
import { WalletService } from '@/service/Wallet';
import { SafeEligibilityError } from '@/utils/error';
import { asMiddlewareChain } from '@/utils/middlewareHelpers';
import { BACKUP_SIGNER_STATUS, getSafeEligibility } from '@/utils/safe';

import { AgentMeta } from '../types';

/**
 * Safe readiness utilities for auto-run.
 *
 * Example:
 * - `optimus` selected on chain X
 * - if master safe exists -> can proceed
 * - if backup signer missing -> returns blocker reason
 */
export const useSafeEligibility = () => {
  const { masterSafes, masterEoa } = useMasterWalletContext();
  const { masterSafesOwners } = useMultisigs(masterSafes);
  const {
    backupOwnerStatus,
    isFetching: isBackupOwnerStatusFetching,
    isError: isBackupOwnerStatusError,
  } = useBackupOwnerStatus();
  const { linkedBackupOwner, linkedBackupOwnerReadFailed } =
    getLinkedBackupOwnerRead(backupOwnerStatus, {
      isFetching: isBackupOwnerStatusFetching,
      isError: isBackupOwnerStatusError,
    });

  const canCreateSafeForChain = useCallback(
    (chainId: EvmChainId) => {
      // Pure readiness check used by deployability gating.
      const eligibility = getSafeEligibility({
        chainId,
        masterSafes,
        masterSafesOwners,
        masterEoa,
        linkedBackupOwner,
        linkedBackupOwnerReadFailed,
      });

      // A failed read clears once it succeeds, so it waits like a load.
      const isLoading =
        eligibility.status === BACKUP_SIGNER_STATUS.Loading ||
        eligibility.status === BACKUP_SIGNER_STATUS.LinkedWalletUnreadable;

      if (eligibility.status === BACKUP_SIGNER_STATUS.HasSafe) {
        return { ok: true, isLoading: false };
      }
      if (eligibility.status === BACKUP_SIGNER_STATUS.Ready) {
        return { ok: true, isLoading: false };
      }

      const reason = (() => {
        if (eligibility.status === BACKUP_SIGNER_STATUS.MissingBackupSigner) {
          return 'Backup signer required';
        }
        if (eligibility.status === BACKUP_SIGNER_STATUS.MultipleBackupSigners) {
          return 'Multiple backup signers detected';
        }
        if (
          eligibility.status === BACKUP_SIGNER_STATUS.LinkedWalletUnreadable
        ) {
          return 'Backup wallet check failed';
        }
        return 'Safe data loading';
      })();

      return { ok: false, reason, isLoading };
    },
    [
      masterEoa,
      masterSafes,
      masterSafesOwners,
      linkedBackupOwner,
      linkedBackupOwnerReadFailed,
    ],
  );

  // Executes safe creation only when the eligibility contract says it is required.
  // Throws for non-actionable states so caller can treat it as a start blocker.
  const createSafeIfNeeded = useCallback(
    async (meta: AgentMeta) => {
      // `meta.chainId`, not the config's home chain: a multi-chain agent
      // (Connect) needs its safe on the chain the instance runs on.
      const eligibility = getSafeEligibility({
        chainId: meta.chainId,
        masterSafes,
        masterSafesOwners,
        masterEoa,
        linkedBackupOwner,
        linkedBackupOwnerReadFailed,
      });

      if (eligibility.status === BACKUP_SIGNER_STATUS.HasSafe) return;

      if (
        !eligibility.canProceed ||
        !eligibility.shouldCreateSafe ||
        !eligibility.backupOwner
      ) {
        throw new SafeEligibilityError(eligibility.status);
      }

      await WalletService.createSafe(
        asMiddlewareChain(meta.chainId),
        eligibility.backupOwner,
      );
    },
    [
      masterEoa,
      masterSafes,
      masterSafesOwners,
      linkedBackupOwner,
      linkedBackupOwnerReadFailed,
    ],
  );

  return { canCreateSafeForChain, createSafeIfNeeded };
};
