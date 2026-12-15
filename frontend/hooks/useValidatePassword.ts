import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { AccountService } from '@/service/Account';
import { getErrorMessage } from '@/utils';
import { LoginRejectedError } from '@/utils/error';

import { useElectronApi } from './useElectronApi';

export type PasswordCheck = 'valid' | 'invalid' | 'failed';

export const useValidatePassword = () => {
  const { isPending, isSuccess, isError, mutateAsync } = useMutation({
    mutationFn: async (password: string) =>
      await AccountService.loginAccount(password),
  });

  const validatePassword = useCallback(
    async (password: string) => {
      try {
        await mutateAsync(password);
        return true;
      } catch (e) {
        console.error(getErrorMessage(e));
        return false;
      }
    },
    [mutateAsync],
  );

  const { logEvent } = useElectronApi();
  // Only a refused password is "invalid"; an unreachable middleware must not read as one.
  const checkPassword = useCallback(
    async (password: string): Promise<PasswordCheck> => {
      try {
        await mutateAsync(password);
        return 'valid';
      } catch (e) {
        if (e instanceof LoginRejectedError) return 'invalid';
        logEvent?.(`Password check failed: ${getErrorMessage(e)}`);
        return 'failed';
      }
    },
    [mutateAsync, logEvent],
  );

  return {
    isLoading: isPending,
    isSuccess,
    isError,
    validatePassword,
    checkPassword,
  };
};
