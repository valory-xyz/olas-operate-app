/** A wrong on-ramp entry sends funds to the wrong chain. */

import {
  EvmChainIdMap,
  SupportedMiddlewareChainMap,
} from '../../constants/chains';
import {
  MIN_ONRAMP_AMOUNT,
  ON_RAMP_CHAIN_MAP,
  onRampTargetOf,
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
      [SupportedMiddlewareChainMap.ethereum]: EvmChainIdMap.Ethereum,
      [SupportedMiddlewareChainMap.gnosis]: EvmChainIdMap.Base,
      [SupportedMiddlewareChainMap.base]: EvmChainIdMap.Base,
      [SupportedMiddlewareChainMap.mode]: EvmChainIdMap.Optimism,
      [SupportedMiddlewareChainMap.optimism]: EvmChainIdMap.Optimism,
      [SupportedMiddlewareChainMap.polygon]: EvmChainIdMap.Polygon,
      [SupportedMiddlewareChainMap.robinhood]: EvmChainIdMap.Base,
      [SupportedMiddlewareChainMap.arbitrum_one]: EvmChainIdMap.Arbitrum,
      [SupportedMiddlewareChainMap.celo]: EvmChainIdMap.Base,
    });
  });
});

describe('onRampTargetOf', () => {
  it.each([
    [SupportedMiddlewareChainMap.gnosis, EvmChainIdMap.Base, 'base', 'ETH'],
    [
      SupportedMiddlewareChainMap.polygon,
      EvmChainIdMap.Polygon,
      'polygon',
      'POL',
    ],
  ] as const)(
    "buys a %s agent the on-ramp chain's native token on its Transak network",
    (homeChain, chainId, networkName, cryptoCurrencyCode) => {
      expect(onRampTargetOf(homeChain)).toEqual({
        chainId,
        networkName,
        cryptoCurrencyCode,
      });
    },
  );
});
