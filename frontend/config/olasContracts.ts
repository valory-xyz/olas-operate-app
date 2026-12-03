import { Contract as MulticallContract } from 'ethers-multicall';

import { SERVICE_REGISTRY_L2_ABI } from '@/abis/serviceRegistryL2';
import { SERVICE_REGISTRY_TOKEN_UTILITY_ABI } from '@/abis/serviceRegistryTokenUtility';
import {
  AgentEvmChainId,
  CONTRACT_TYPE,
  EvmChainId,
  isAgentEvmChainId,
  SERVICE_REGISTRY_ADDRESSES,
  SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES,
} from '@/constants';

type ContractsByType = {
  [contractType: string]: MulticallContract;
};

const contractsOn = (chainId: AgentEvmChainId): ContractsByType => ({
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[chainId],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES[chainId],
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
});

/** Each agent chain's registry contracts: no agent runs on a funding-only chain. */
export const OLAS_CONTRACTS = Object.fromEntries(
  (Object.keys(SERVICE_REGISTRY_ADDRESSES).map(Number) as EvmChainId[])
    .filter(isAgentEvmChainId)
    .map((chainId) => [chainId, contractsOn(chainId)]),
) as Record<AgentEvmChainId, ContractsByType>;
