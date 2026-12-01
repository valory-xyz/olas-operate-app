import { EvmChainId, EvmChainIdMap } from './chains';

/** Each chain's ServiceRegistry (L2; L1 on Ethereum). */
export const SERVICE_REGISTRY_ADDRESSES: Record<EvmChainId, string> = {
  [EvmChainIdMap.Gnosis]: '0x9338b5153AE39BB89f50468E608eD9d764B755fD',
  [EvmChainIdMap.Base]: '0x3C1fF68f5aa342D296d4DEe4Bb1cACCA912D95fE',
  [EvmChainIdMap.Mode]: '0x3C1fF68f5aa342D296d4DEe4Bb1cACCA912D95fE',
  [EvmChainIdMap.Optimism]: '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
  [EvmChainIdMap.Polygon]: '0xE3607b00E75f6405248323A9417ff6b39B244b50',
  [EvmChainIdMap.Robinhood]: '0xE3607b00E75f6405248323A9417ff6b39B244b50',
  [EvmChainIdMap.Ethereum]: '0x48b6af7B12C71f09e2fC8aF4855De4Ff54e775cA',
  [EvmChainIdMap.Arbitrum]: '0xE3607b00E75f6405248323A9417ff6b39B244b50',
  [EvmChainIdMap.Celo]: '0xE3607b00E75f6405248323A9417ff6b39B244b50',
};

/** Each chain's ServiceRegistryTokenUtility. */
export const SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES: Record<
  EvmChainId,
  string
> = {
  [EvmChainIdMap.Gnosis]: '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
  [EvmChainIdMap.Base]: '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
  [EvmChainIdMap.Mode]: '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
  [EvmChainIdMap.Optimism]: '0xBb7e1D6Cb6F243D6bdE81CE92a9f2aFF7Fbe7eac',
  [EvmChainIdMap.Polygon]: '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
  [EvmChainIdMap.Robinhood]: '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
  [EvmChainIdMap.Ethereum]: '0x3Fb926116D454b95c669B6Bf2E7c3bad8d19affA',
  [EvmChainIdMap.Arbitrum]: '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
  [EvmChainIdMap.Celo]: '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
};
