import { useMutation, useQueryClient } from '@tanstack/react-query';

import { REACT_QUERY_KEYS } from '@/constants';
import {
  ApplyBackupOwnerRequest,
  BackupWalletService,
} from '@/service/BackupWalletService';
import { BackupOwnerStatus } from '@/types';

export const useApplyBackupOwner = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: ApplyBackupOwnerRequest) =>
      BackupWalletService.applyBackupOwner(request),
    // Safe creation trusts a cached linked wallet during a refetch, so the cache must
    // hold the new one at once, or nothing if the link may have half-applied.
    onSuccess: ({ canonical_backup_owner }) => {
      queryClient.setQueryData<BackupOwnerStatus>(
        REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY,
        (status) => status && { ...status, canonical_backup_owner },
      );
    },
    onError: () => {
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
