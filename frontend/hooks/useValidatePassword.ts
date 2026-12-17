import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { AccountService, LoginRejectedError } from '@/service/Account';
import { getErrorMessage } from '@/utils';
import { PasswordAttemptsError } from '@/utils/error';

import { useElectronApi } from './useElectronApi';
import { useOnPasswordRefused } from './usePasswordLimiter';

/** `refused`: see `PasswordAttemptsError`. */
export type PasswordCheck = 'valid' | 'invalid' | 'refused' | 'failed';

export const useValidatePassword = () => {
  const { isPending, isSuccess, isError, mutateAsync } = useMutation({
    mutationFn: async (password: string) =>
      await AccountService.loginAccount(password),
  });

  const { logEvent } = useElectronApi();
  const onRefused = useOnPasswordRefused();
  const [lastCheck, setLastCheck] = useState<PasswordCheck | null>(null);
  // Only a wrong password is "invalid"; an unreachable middleware must not read as one.
  const runCheck = useCallback(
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

  const checkPassword = useCallback(
    async (password: string) => {
      setLastCheck(null);
      const check = await runCheck(password);
      setLastCheck(check);
      return check;
    },
    [runCheck],
  );

  const validatePassword = useCallback(
    async (password: string) => (await checkPassword(password)) === 'valid',
    [checkPassword],
  );

  return {
    isLoading: isPending,
    isSuccess,
    isError,
    lastCheck,
    validatePassword,
    checkPassword,
  };
};
