import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { AccountService, LoginRejectedError } from '@/service/Account';
import { getErrorMessage } from '@/utils';

import { useElectronApi } from './useElectronApi';

export type PasswordCheck = 'valid' | 'invalid' | 'failed';

export const useValidatePassword = () => {
  const { isPending, isSuccess, isError, mutateAsync } = useMutation({
    mutationFn: async (password: string) =>
      await AccountService.loginAccount(password),
  });

  const { logEvent } = useElectronApi();
  // Only a refused password is "invalid"; an unreachable middleware must not read as one.
  const checkPassword = useCallback(
    async (password: string): Promise<PasswordCheck> => {
      try {
        await mutateAsync(password);
        return 'valid';
      } catch (e) {
        console.error(getErrorMessage(e));
        if (e instanceof LoginRejectedError) return 'invalid';
        logEvent?.(`Password check failed: ${getErrorMessage(e)}`);
        return 'failed';
      }
    },
    [mutateAsync, logEvent],
  );

  const validatePassword = useCallback(
    async (password: string) => (await checkPassword(password)) === 'valid',
    [checkPassword],
  );

  return {
    isLoading: isPending,
    isSuccess,
    isError,
    validatePassword,
    checkPassword,
  };
};
