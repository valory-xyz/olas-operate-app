import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useReducer } from 'react';
import { useInterval } from 'usehooks-ts';

import { PASSWORD_ATTEMPTS_MESSAGE } from '@/constants/errors';
import { ONE_SECOND_INTERVAL } from '@/constants/intervals';
import { REACT_QUERY_KEYS } from '@/constants/reactQueryKeys';
import { AccountService, PasswordLimiterStatus } from '@/service/Account';
import { getErrorMessage, PasswordAttemptsError } from '@/utils/error';

import { useElectronApi } from './useElectronApi';

// A one-second stand-in wait for a slowed refusal without `retry_after`; the re-read replaces it.
const UNKNOWN_WAIT_SECONDS = 1;

/** The cached limiter state; `refused` marks one this app recorded from a refusal rather than read. */
type LimiterEntry = PasswordLimiterStatus & { refused?: true };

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
      const hasNoWait = error.state === 'slowed' && !error.retryAfter;
      queryClient.setQueryData<LimiterEntry>(queryKey, {
        state: error.state,
        retry_after: hasNoWait ? UNKNOWN_WAIT_SECONDS : error.retryAfter,
        refused: true,
      });
      if (hasNoWait) await queryClient.invalidateQueries({ queryKey });
    },
    [queryClient],
  );
};

/** A recovery-phrase reset or a completed wallet recovery clears the middleware's limiter; this clears the cached state with it. */
export const useOnPasswordLimiterReset = () => {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      queryClient.setQueryData<PasswordLimiterStatus>(
        REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY,
        { state: 'open', retry_after: null },
      ),
    [queryClient],
  );
};

/** Too-many-attempts state shared by every password prompt; a failed status read never blocks. */
export const usePasswordLimiter = () => {
  const { logEvent } = useElectronApi();
  const {
    data: entry,
    dataUpdatedAt,
    isError,
    refetch,
  } = useQuery<LimiterEntry>({
    queryKey: REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY,
    queryFn: async () => {
      try {
        return await AccountService.getPasswordLimiterStatus();
      } catch (e) {
        logEvent?.(
          `Password limiter status read failed: ${getErrorMessage(e)}`,
        );
        throw e;
      }
    },
    refetchOnMount: 'always',
    retry: false,
  });
  // A failed read keeps the last successful read cached: ignore it, but not a refusal recorded here.
  const data = isError && !entry?.refused ? undefined : entry;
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

  const isLocked = data?.state === 'locked';
  const message = isLocked
    ? PASSWORD_ATTEMPTS_MESSAGE.locked
    : secondsLeft > 0
      ? PASSWORD_ATTEMPTS_MESSAGE.slowed(secondsLeft)
      : null;

  return { message, isBlocked: message !== null, isLocked, onRefused };
};
