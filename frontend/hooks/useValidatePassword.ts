import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { AccountService, LoginRejectedError } from '@/service/Account';
import { getErrorMessage } from '@/utils';
import { PasswordAttemptsError } from '@/utils/error';

import { useElectronApi } from './useElectronApi';
import { useOnPasswordRefused } from './usePasswordLimiter';

/** `refused`: the middleware did not check the password, too many wrong tries. */
export type PasswordCheck = 'valid' | 'invalid' | 'refused' | 'failed';

export const useValidatePassword = () => {
  const { isPending, isSuccess, isError, error, mutateAsync } = useMutation({
    mutationFn: async (password: string) =>
      await AccountService.loginAccount(password),
  });

  const { logEvent } = useElectronApi();
  const onRefused = useOnPasswordRefused();
  // Only a refused password is "invalid"; an unreachable middleware must not read as one.
  const checkPassword = useCallback(
    async (password: string): Promise<PasswordCheck> => {
      try {
        await mutateAsync(password);
        return 'valid';
      } catch (e) {
        console.error(getErrorMessage(e));
        if (e instanceof LoginRejectedError) return 'invalid';
        if (e instanceof PasswordAttemptsError) {
          onRefused(e);
          return 'refused';
        }
        logEvent?.(`Password check failed: ${getErrorMessage(e)}`);
        return 'failed';
      }
    },
    [mutateAsync, logEvent, onRefused],
  );

  const validatePassword = useCallback(
    async (password: string) => (await checkPassword(password)) === 'valid',
    [checkPassword],
  );

  return {
    isLoading: isPending,
    isSuccess,
    isError,
    isRefused: error instanceof PasswordAttemptsError,
    validatePassword,
    checkPassword,
  };
};
