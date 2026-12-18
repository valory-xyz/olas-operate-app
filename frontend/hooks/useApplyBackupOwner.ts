import { useMutation, useQueryClient } from '@tanstack/react-query';

import { REACT_QUERY_KEYS } from '@/constants';
import {
  ApplyBackupOwnerRequest,
  BackupWalletService,
} from '@/service/BackupWalletService';
import { BackupOwnerStatus } from '@/types';
import { PasswordAttemptsError } from '@/utils/error';

import { useOnPasswordRefused } from './usePasswordLimiter';

export const useApplyBackupOwner = () => {
  const queryClient = useQueryClient();
  const onPasswordRefused = useOnPasswordRefused();

  return useMutation({
    mutationFn: (request: ApplyBackupOwnerRequest) =>
      BackupWalletService.applyBackupOwner(request),
    // Safe creation trusts the cached linked wallet (docs/features/wallet.md).
    onSuccess: ({ canonical_backup_owner }) => {
      queryClient.setQueryData<BackupOwnerStatus>(
        REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
        (status) => status && { ...status, canonical_backup_owner },
      );
    },
    onError: (error) => {
      if (error instanceof PasswordAttemptsError) onPasswordRefused(error);
      queryClient.resetQueries({
        queryKey: REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
      });
    },
  });
};
