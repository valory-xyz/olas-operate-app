import { CHAIN_CONFIG } from '@/config/chains';
import { EvmChainId } from '@/constants';
import { ChainBalanceState } from '@/types/Balance';

import { useBalanceContext } from './useBalanceContext';
import { useService } from './useService';
import { useServices } from './useServices';
import { useMasterWalletContext } from './useWallet';

/** The state of one wallet's balances on a chain, as the screens show it. */
export type BalanceStatus = ChainBalanceState & {
  chainName: string;
  /** The first read is still running */
  isLoading: boolean;
};

/** Whether the Pearl Wallet's balances on a chain are current. */
export const usePearlWalletBalanceStatus = (
  chainId: EvmChainId,
): BalanceStatus => {
  const { getChainBalanceState, isLoading } = useBalanceContext();
  const { getMasterSafeOf } = useMasterWalletContext();
  return {
    ...getChainBalanceState(chainId, getMasterSafeOf?.(chainId)?.address),
    chainName: CHAIN_CONFIG[chainId].name,
    isLoading,
  };
};

/** Whether the selected agent's wallet balances are current. */
export const useAgentWalletBalanceStatus = (): BalanceStatus => {
  const { getChainBalanceState, isLoading } = useBalanceContext();
  const { selectedAgentConfig, selectedService } = useServices();
  const { getServiceSafeOf } = useService(selectedService?.service_config_id);

  const { evmHomeChainId } = selectedAgentConfig;
  const agentSafe = getServiceSafeOf(
    evmHomeChainId,
    selectedService?.service_config_id,
  );
  return {
    ...getChainBalanceState(evmHomeChainId, agentSafe?.address),
    chainName: CHAIN_CONFIG[evmHomeChainId].name,
    isLoading,
  };
};
