import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { REACT_QUERY_KEYS } from '@/constants';
import { useAutoRunHold } from '@/context/AutoRunHoldProvider';
import { RequestedTransfer, TransferOutcome, TransferResult } from '@/types';

import { useBalanceAndRefillRequirementsContext } from './useBalanceAndRefillRequirementsContext';
import { useBalanceContext } from './useBalanceContext';

export type MoneyActionState =
  | { step: 'idle' }
  | { step: 'in_progress' }
  | { step: TransferOutcome; result: TransferResult };

export type MoneyRequest = {
  requested: RequestedTransfer[];
  send: () => Promise<TransferResult>;
};

/** No mutation: react-query would hold a request back while offline and send it later. */
export const useMoneyAction = ({ holdsAutoRun = false } = {}) => {
  const { hold } = useAutoRunHold();
  const { expireBalances, updateBalances } = useBalanceContext();
  const { refetch: refetchRequirements } =
    useBalanceAndRefillRequirementsContext();
  const queryClient = useQueryClient();

  const [state, setState] = useState<MoneyActionState>({ step: 'idle' });
  const [request, setRequest] = useState<MoneyRequest | null>(null);
  const isRunningRef = useRef(false);

  const readBalancesAgain = useCallback(async () => {
    expireBalances();
    const throwOnError = true;
    const reads = {
      balances: updateBalances({ throwOnError }),
      'funding requirements': refetchRequirements({ throwOnError }),
      'withdrawable balances': queryClient.invalidateQueries(
        { queryKey: REACT_QUERY_KEYS.ALL_SAFE_WITHDRAWABLE_BALANCES_KEY },
        { throwOnError },
      ),
    };
    const names = Object.keys(reads);
    const results = await Promise.allSettled<unknown>(Object.values(reads));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return;
      console.error(
        `Error reading the ${names[index]} after a transfer:`,
        result.reason,
      );
    });
  }, [expireBalances, queryClient, refetchRequirements, updateBalances]);

  /** Resolves with the result, or null when another request is still running. */
  const run = useCallback(
    async (newRequest: MoneyRequest): Promise<TransferResult | null> => {
      if (isRunningRef.current) return null;
      isRunningRef.current = true;
      setRequest(newRequest);
      setState({ step: 'in_progress' });

      const release = holdsAutoRun ? await hold() : null;
      try {
        const result = await newRequest.send();
        setState({ step: result.outcome, result });
        readBalancesAgain();
        return result;
      } catch (error) {
        setState({ step: 'idle' });
        throw error;
      } finally {
        release?.();
        isRunningRef.current = false;
      }
    },
    [hold, holdsAutoRun, readBalancesAgain],
  );

  const reset = useCallback(() => {
    setState({ step: 'idle' });
    setRequest(null);
  }, []);

  return { state, request, run, reset };
};

export type MoneyAction = ReturnType<typeof useMoneyAction>;
