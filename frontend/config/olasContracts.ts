import { Contract as MulticallContract } from 'ethers-multicall';
import { mapValues } from 'lodash';

import { SERVICE_REGISTRY_L2_ABI } from '@/abis/serviceRegistryL2';
import { SERVICE_REGISTRY_TOKEN_UTILITY_ABI } from '@/abis/serviceRegistryTokenUtility';
import {
  CONTRACT_TYPE,
  EvmChainId,
  SERVICE_REGISTRY_ADDRESSES,
  SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES,
} from '@/constants';

type ContractsByType = {
  [contractType: string]: MulticallContract;
};

// Ethereum's L1 ServiceRegistry is read through the L2 ABI's shared calls.
const contractsOn = (chainId: EvmChainId): ContractsByType => ({
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[chainId],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES[chainId],
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
});

// One entry per chain in SERVICE_REGISTRY_ADDRESSES (a new chain also needs SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES).
export const OLAS_CONTRACTS: Record<EvmChainId, ContractsByType> = mapValues(
  SERVICE_REGISTRY_ADDRESSES,
  (_, chainId) => contractsOn(Number(chainId) as EvmChainId),
);
