import { Contract as MulticallContract } from 'ethers-multicall';

import { SERVICE_REGISTRY_L2_ABI } from '@/abis/serviceRegistryL2';
import { SERVICE_REGISTRY_TOKEN_UTILITY_ABI } from '@/abis/serviceRegistryTokenUtility';
import { CONTRACT_TYPE, EvmChainId, EvmChainIdMap } from '@/constants';
import { SERVICE_REGISTRY_ADDRESSES } from '@/constants/serviceRegistry';

type ContractsByType = {
  [contractType: string]: MulticallContract;
};

const GNOSIS_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Gnosis],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const BASE_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Base],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const MODE_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Mode],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const OPTIMISM_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Optimism],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0xBb7e1D6Cb6F243D6bdE81CE92a9f2aFF7Fbe7eac',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const POLYGON_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Polygon],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

// autonolas-registries scripts/deployment/l2/globals_robinhood_mainnet.json (PR #325)
const ROBINHOOD_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Robinhood],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

// L1 ServiceRegistry, read through the L2 ABI's shared `getService`/`ownerOf`.
const ETHEREUM_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Ethereum],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x3Fb926116D454b95c669B6Bf2E7c3bad8d19affA',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const ARBITRUM_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Arbitrum],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

const CELO_OLAS_CONTRACTS: ContractsByType = {
  [CONTRACT_TYPE.ServiceRegistryL2]: new MulticallContract(
    SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Celo],
    SERVICE_REGISTRY_L2_ABI,
  ),
  [CONTRACT_TYPE.ServiceRegistryTokenUtility]: new MulticallContract(
    '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    SERVICE_REGISTRY_TOKEN_UTILITY_ABI,
  ),
};

export const OLAS_CONTRACTS: {
  [evmHomeChainId in EvmChainId]: ContractsByType;
} = {
  [EvmChainIdMap.Gnosis]: GNOSIS_OLAS_CONTRACTS,
  [EvmChainIdMap.Base]: BASE_OLAS_CONTRACTS,
  [EvmChainIdMap.Mode]: MODE_OLAS_CONTRACTS,
  [EvmChainIdMap.Optimism]: OPTIMISM_OLAS_CONTRACTS,
  [EvmChainIdMap.Polygon]: POLYGON_OLAS_CONTRACTS,
  [EvmChainIdMap.Robinhood]: ROBINHOOD_OLAS_CONTRACTS,
  [EvmChainIdMap.Ethereum]: ETHEREUM_OLAS_CONTRACTS,
  [EvmChainIdMap.Arbitrum]: ARBITRUM_OLAS_CONTRACTS,
  [EvmChainIdMap.Celo]: CELO_OLAS_CONTRACTS,
};
