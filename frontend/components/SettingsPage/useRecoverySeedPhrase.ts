import { useMutation } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useOnPasswordRefused } from '@/hooks/usePasswordLimiter';
import { WalletService } from '@/service/Wallet';
import { getErrorMessage } from '@/utils';
import { PasswordAttemptsError } from '@/utils/error';

export const useRecoverySeedPhrase = () => {
  const onRefused = useOnPasswordRefused();
  const { isPending, isSuccess, isError, error, mutateAsync } = useMutation({
    mutationFn: async (password: string) =>
      await WalletService.getRecoverySeedPhrase(password),
    onError: (e) => {
      if (e instanceof PasswordAttemptsError) onRefused(e);
    },
  });

  const getRecoverySeedPhrase = useCallback(
    async (password: string) => {
      return await mutateAsync(password);
    },
    [mutateAsync],
  );

  const errorMessage = useMemo(() => {
    // A too-many-attempts refusal is shown by `usePasswordLimiter`.
    if (!isError || error instanceof PasswordAttemptsError) return null;
    const defaultMessage =
      'Failed to retrieve recovery phrase. Please try again later.';
    return getErrorMessage(error, defaultMessage);
  }, [isError, error]);

  return {
    isLoading: isPending,
    isSuccess,
    isError,
    getRecoverySeedPhrase,
    errorMessage,
  };
};
