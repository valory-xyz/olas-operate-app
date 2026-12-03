import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { REACT_QUERY_KEYS } from '@/constants';
import { EvmChainId } from '@/constants/chains';
import { FIFTEEN_MINUTE_INTERVAL } from '@/constants/intervals';
import { TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN } from '@/constants/urls';
import { AgentTransactionHistoryService } from '@/service/AgentTransactionHistory';
import { Address } from '@/types/Address';
import {
  AgentTransactionHistoryResponse,
  FUNDS_CATEGORY,
  FundsMovement,
  TransactionHistoryRow,
  TransactionHistoryTransfer,
  TransferDirection,
} from '@/types/TransactionHistory';
import { computeIsDataDelayed, isOlasAgentToMaster } from '@/utils';
import { areAddressesEqual } from '@/utils/address';

type UseAgentTransactionHistoryArgs = {
  chainId: EvmChainId | undefined;
  agentSafe: Address | undefined;
};

// Direction comes from category: the Agent Signer leg also carries agentSafe.
const directionForAgent = (
  category: FundsMovement['category'],
): TransferDirection => {
  if (category === FUNDS_CATEGORY.MASTER_TO_AGENT) return 'in';
  if (category === FUNDS_CATEGORY.AGENT_SAFE_TO_AGENT_EOA) return 'internal';
  return 'out';
};

const toTransfer = (movement: FundsMovement): TransactionHistoryTransfer => ({
  tokenAddress: (movement.token as Address | null) ?? null,
  amount: movement.amount,
  direction: directionForAgent(movement.category),
});

// Which Agent Wallet address a Pearl Safe funding leg landed on.
type RecipientSide = 'safe' | 'signer';

const recipientSide = (movement: FundsMovement): RecipientSide =>
  movement.category === FUNDS_CATEGORY.MASTER_TO_AGENT &&
  !!movement.agentSafe?.id &&
  !areAddressesEqual(movement.to, movement.agentSafe.id)
    ? 'signer'
    : 'safe';

// A multi-token movement in one tx renders as one row with several transfers.
const groupMovementsByTxCategoryAndSide = (
  movements: FundsMovement[],
): TransactionHistoryRow[] => {
  const byKey = new Map<string, TransactionHistoryRow>();
  for (const movement of movements) {
    const side = recipientSide(movement);
    const key = `${movement.transactionHash}::${movement.category}::${side}`;
    const transfer = toTransfer(movement);
    const existing = byKey.get(key);
    if (existing) {
      existing.transfers.push(transfer);
      continue;
    }
    byKey.set(key, {
      id: key,
      category: movement.category,
      blockTimestamp: Number(movement.blockTimestamp),
      transactionHash: movement.transactionHash,
      agentSafeAddress: (movement.agentSafe?.id as Address | null) ?? null,
      agentInstanceAddress:
        side === 'signer' ? (movement.to as Address) : undefined,
      agentIds:
        movement.agentSafe?.service?.agentIds ??
        movement.service?.agentIds ??
        null,
      serviceId:
        movement.agentSafe?.service?.id ?? movement.service?.id ?? null,
      transfers: [transfer],
    });
  }
  return Array.from(byKey.values());
};

export const buildAgentTransactionHistoryRows = (
  data: AgentTransactionHistoryResponse,
  chainId?: EvmChainId,
): TransactionHistoryRow[] => {
  const movements = data.fundsMovements.filter(
    (m) => !isOlasAgentToMaster(m, chainId), // hide reward sweeps
  );
  return groupMovementsByTxCategoryAndSide(movements).sort(
    (a, b) => b.blockTimestamp - a.blockTimestamp,
  );
};

export const useAgentTransactionHistory = ({
  chainId,
  agentSafe,
}: UseAgentTransactionHistoryArgs) => {
  const hasSubgraphUrl = Boolean(
    chainId && TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId],
  );
  const enabled = Boolean(chainId && agentSafe && hasSubgraphUrl);
  const isUnavailable = Boolean(chainId && agentSafe && !hasSubgraphUrl);

  const query = useQuery({
    queryKey:
      chainId && agentSafe
        ? REACT_QUERY_KEYS.AGENT_TRANSACTION_HISTORY_KEY(chainId, agentSafe)
        : ['agentTransactionHistory', 'disabled'],
    queryFn: () =>
      AgentTransactionHistoryService.getAll({
        chainId: chainId!,
        agentSafe: agentSafe!,
      }),
    enabled,
    refetchInterval: FIFTEEN_MINUTE_INTERVAL,
  });

  const rows = useMemo(() => {
    if (!query.data || !agentSafe) return [];
    return buildAgentTransactionHistoryRows(query.data, chainId);
  }, [query.data, agentSafe, chainId]);

  const isDataDelayed = useMemo(
    () => computeIsDataDelayed(query.data?._meta),
    [query.data],
  );

  return {
    rows,
    meta: query.data?._meta ?? null,
    isDataDelayed,
    isLoading: query.isLoading,
    isSuccess: query.isSuccess,
    isError: query.isError,
    isUnavailable,
    refetch: query.refetch,
  };
};
