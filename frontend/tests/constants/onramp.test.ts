/**
 * ON_RAMP_CHAIN_MAP decides which chain the user buys on for each agent chain;
 * a wrong entry sends funds to the wrong chain.
 */

import {
  EvmChainIdMap,
  SupportedMiddlewareChainMap,
} from '../../constants/chains';
import {
  MIN_ONRAMP_AMOUNT,
  ON_RAMP_CHAIN_MAP,
  TRANSAK_NETWORKS,
} from '../../constants/onramp';

describe('MIN_ONRAMP_AMOUNT', () => {
  it('is set to 5 USD', () => {
    expect(MIN_ONRAMP_AMOUNT).toBe(5);
  });
});

describe('TRANSAK_NETWORKS', () => {
  it("names each on-ramp chain as Transak's network", () => {
    expect(TRANSAK_NETWORKS).toEqual({
      1: 'ethereum',
      8453: 'base',
      10: 'optimism',
      137: 'polygon',
      42161: 'arbitrum',
    });
  });
});

describe('ON_RAMP_CHAIN_MAP', () => {
  it('on-ramps each agent chain on its own chain, or on one with a fiat ramp', () => {
    expect(ON_RAMP_CHAIN_MAP).toEqual({
      [SupportedMiddlewareChainMap.ethereum]: { chain: EvmChainIdMap.Ethereum },
      [SupportedMiddlewareChainMap.gnosis]: { chain: EvmChainIdMap.Base },
      [SupportedMiddlewareChainMap.base]: { chain: EvmChainIdMap.Base },
      [SupportedMiddlewareChainMap.mode]: { chain: EvmChainIdMap.Optimism },
      [SupportedMiddlewareChainMap.optimism]: { chain: EvmChainIdMap.Optimism },
      [SupportedMiddlewareChainMap.polygon]: { chain: EvmChainIdMap.Polygon },
      [SupportedMiddlewareChainMap.robinhood]: { chain: EvmChainIdMap.Base },
      [SupportedMiddlewareChainMap.arbitrum_one]: {
        chain: EvmChainIdMap.Arbitrum,
      },
      [SupportedMiddlewareChainMap.celo]: { chain: EvmChainIdMap.Base },
    });
  });
});
