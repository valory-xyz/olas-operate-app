import { EvmChainId, EvmChainIdMap } from './chains';

/** Each chain's ServiceRegistry(L2), read by `OLAS_CONTRACTS` and `computeAgentId`. */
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
