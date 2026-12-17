import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer } from 'react';

import { PASSWORD_ATTEMPTS_MESSAGE } from '@/constants/errors';
import { ONE_SECOND_INTERVAL } from '@/constants/intervals';
import { REACT_QUERY_KEYS } from '@/constants/reactQueryKeys';
import { AccountService, PasswordLimiterStatus } from '@/service/Account';
import { PasswordAttemptsError } from '@/utils/error';

const secondsUntil = (deadline: number | null) =>
  deadline === null
    ? 0
    : Math.max(0, Math.ceil((deadline - Date.now()) / ONE_SECOND_INTERVAL));

/** Records a refused password try so every open prompt shows it. */
export const useOnPasswordRefused = () => {
  const queryClient = useQueryClient();
  return useCallback(
    async (error: PasswordAttemptsError) => {
      const queryKey = REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY;
      // A status read still in flight predates this refusal and must not overwrite it.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PasswordLimiterStatus>(queryKey, {
        state: error.state,
        retry_after: error.retryAfter,
      });
    },
    [queryClient],
  );
};

/**
 * The "too many attempts" state shared by every password prompt. Reads the
 * middleware's status when a prompt opens and counts down from its
 * `retry_after`, re-reading the status when the countdown ends. A status that
 * cannot be read leaves the prompt open.
 */
export const usePasswordLimiter = () => {
  const { data, dataUpdatedAt, refetch } = useQuery({
    queryKey: REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY,
    queryFn: AccountService.getPasswordLimiterStatus,
    refetchOnMount: 'always',
    retry: false,
  });
  const onRefused = useOnPasswordRefused();
  const [, tick] = useReducer((count: number) => count + 1, 0);

  // One deadline per status read, so every prompt reading it shows the same seconds.
  const deadline =
    data?.state === 'slowed' && data.retry_after
      ? dataUpdatedAt + data.retry_after * ONE_SECOND_INTERVAL
      : null;
  const secondsLeft = secondsUntil(deadline);

  useEffect(() => {
    if (secondsUntil(deadline) === 0) return;
    const interval = setInterval(() => {
      tick();
      if (secondsUntil(deadline) > 0) return;
      clearInterval(interval);
      refetch({ cancelRefetch: false });
    }, ONE_SECOND_INTERVAL);
    return () => clearInterval(interval);
  }, [deadline, refetch]);

  const message =
    data?.state === 'locked'
      ? PASSWORD_ATTEMPTS_MESSAGE.locked
      : secondsLeft > 0
        ? PASSWORD_ATTEMPTS_MESSAGE.slowed(secondsLeft)
        : null;

  return { message, isBlocked: message !== null, onRefused };
};
