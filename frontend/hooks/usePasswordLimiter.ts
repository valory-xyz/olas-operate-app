import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useReducer } from 'react';
import { useInterval } from 'usehooks-ts';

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
      // With no wait to count down from, only the middleware can say what is left.
      if (error.state === 'slowed' && !error.retryAfter) {
        await queryClient.invalidateQueries({ queryKey });
        return;
      }
      queryClient.setQueryData<PasswordLimiterStatus>(queryKey, {
        state: error.state,
        retry_after: error.retryAfter,
      });
    },
    [queryClient],
  );
};

/** Too-many-attempts state shared by every password prompt; a failed status read never blocks. */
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

  useInterval(
    () => {
      tick();
      if (secondsUntil(deadline) === 0) refetch({ cancelRefetch: false });
    },
    secondsLeft > 0 ? ONE_SECOND_INTERVAL : null,
  );

  const message =
    data?.state === 'locked'
      ? PASSWORD_ATTEMPTS_MESSAGE.locked
      : secondsLeft > 0
        ? PASSWORD_ATTEMPTS_MESSAGE.slowed(secondsLeft)
        : null;

  return { message, isBlocked: message !== null, onRefused };
};
