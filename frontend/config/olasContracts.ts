import { Contract as MulticallContract } from 'ethers-multicall';

import { SERVICE_REGISTRY_L2_ABI } from '@/abis/serviceRegistryL2';
import { SERVICE_REGISTRY_TOKEN_UTILITY_ABI } from '@/abis/serviceRegistryTokenUtility';
import {
  CONTRACT_TYPE,
  EvmChainId,
  EvmChainIdMap,
  SERVICE_REGISTRY_ADDRESSES,
  SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES,
} from '@/constants';

type ContractsByType = {
  [contractType: string]: MulticallContract;
};

// Ethereum's L1 ServiceRegistry is read through the L2 ABI's shared
// `getService`/`ownerOf`.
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

export const OLAS_CONTRACTS: Record<EvmChainId, ContractsByType> = {
  [EvmChainIdMap.Gnosis]: contractsOn(EvmChainIdMap.Gnosis),
  [EvmChainIdMap.Base]: contractsOn(EvmChainIdMap.Base),
  [EvmChainIdMap.Mode]: contractsOn(EvmChainIdMap.Mode),
  [EvmChainIdMap.Optimism]: contractsOn(EvmChainIdMap.Optimism),
  [EvmChainIdMap.Polygon]: contractsOn(EvmChainIdMap.Polygon),
  [EvmChainIdMap.Robinhood]: contractsOn(EvmChainIdMap.Robinhood),
  [EvmChainIdMap.Ethereum]: contractsOn(EvmChainIdMap.Ethereum),
  [EvmChainIdMap.Arbitrum]: contractsOn(EvmChainIdMap.Arbitrum),
  [EvmChainIdMap.Celo]: contractsOn(EvmChainIdMap.Celo),
};
