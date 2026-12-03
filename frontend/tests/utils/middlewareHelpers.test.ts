import { GNOSIS_TOKEN_CONFIG, TokenSymbolMap } from '../../config/tokens';
import { AddressZero } from '../../constants/address';
import {
  EvmChainIdMap,
  isAgentMiddlewareChain,
  MiddlewareChainMap,
  SupportedMiddlewareChainMap,
} from '../../constants/chains';
import { Address } from '../../types';
import {
  asAgentEvmChainId,
  asEvmChainDetails,
  asEvmChainId,
  asMiddlewareChain,
  getTokenDetailsFromAddress,
  onRampTargetOf,
} from '../../utils/middlewareHelpers';
import { INVALID_CHAIN_ID, UNKNOWN_TOKEN_ADDRESS } from '../helpers/factories';

describe('asEvmChainId', () => {
  it('converts gnosis to 100', () => {
    expect(asEvmChainId(MiddlewareChainMap.GNOSIS)).toBe(EvmChainIdMap.Gnosis);
  });

  it('converts base to 8453', () => {
    expect(asEvmChainId(MiddlewareChainMap.BASE)).toBe(EvmChainIdMap.Base);
  });

  it('converts mode to 34443', () => {
    expect(asEvmChainId(MiddlewareChainMap.MODE)).toBe(EvmChainIdMap.Mode);
  });

  it('converts optimism to 10', () => {
    expect(asEvmChainId(MiddlewareChainMap.OPTIMISM)).toBe(
      EvmChainIdMap.Optimism,
    );
  });

  it('converts robinhood to 4663', () => {
    expect(asEvmChainId(MiddlewareChainMap.ROBINHOOD)).toBe(
      EvmChainIdMap.Robinhood,
    );
  });

  it('converts polygon to 137', () => {
    expect(asEvmChainId(MiddlewareChainMap.POLYGON)).toBe(
      EvmChainIdMap.Polygon,
    );
  });

  it.each([
    [MiddlewareChainMap.ETHEREUM, EvmChainIdMap.Ethereum],
    [MiddlewareChainMap.ARBITRUM_ONE, EvmChainIdMap.Arbitrum],
    [MiddlewareChainMap.CELO, EvmChainIdMap.Celo],
  ])('converts %s, a Connect chain, to %s', (chain, chainId) => {
    expect(asEvmChainId(chain)).toBe(chainId);
    expect(asMiddlewareChain(chainId)).toBe(chain);
  });

  it('describes Celo with CELO as its native token', () => {
    expect(asEvmChainDetails(MiddlewareChainMap.CELO)).toEqual({
      name: 'celo',
      displayName: 'Celo',
      symbol: TokenSymbolMap.CELO,
      chainId: EvmChainIdMap.Celo,
    });
  });

  it('throws for invalid chain', () => {
    expect(() => asEvmChainId('invalid')).toThrow(
      'Invalid middleware chain enum',
    );
  });

  it('throws for undefined', () => {
    expect(() => asEvmChainId(undefined)).toThrow(
      'Invalid middleware chain enum',
    );
  });
});

describe('asEvmChainDetails', () => {
  it('returns correct details for ethereum', () => {
    const result = asEvmChainDetails(MiddlewareChainMap.ETHEREUM);
    expect(result.name).toBe('ethereum');
    expect(result.displayName).toBe('Ethereum');
    expect(result.symbol).toBe(TokenSymbolMap.ETH);
    expect(result.chainId).toBe(EvmChainIdMap.Ethereum);
  });

  it('returns correct details for arbitrum_one', () => {
    const result = asEvmChainDetails(MiddlewareChainMap.ARBITRUM_ONE);
    expect(result.name).toBe('arbitrum_one');
    expect(result.displayName).toBe('Arbitrum');
    expect(result.symbol).toBe(TokenSymbolMap.ETH);
    expect(result.chainId).toBe(EvmChainIdMap.Arbitrum);
  });

  it('returns correct details for gnosis', () => {
    const result = asEvmChainDetails(MiddlewareChainMap.GNOSIS);
    expect(result.name).toBe('gnosis');
    expect(result.displayName).toBe('Gnosis');
    expect(result.symbol).toBe(TokenSymbolMap.XDAI);
  });

  it('returns correct details for polygon', () => {
    const result = asEvmChainDetails(MiddlewareChainMap.POLYGON);
    expect(result.symbol).toBe(TokenSymbolMap.POL);
  });

  it('returns correct details for robinhood', () => {
    const result = asEvmChainDetails(MiddlewareChainMap.ROBINHOOD);
    expect(result.symbol).toBe(TokenSymbolMap.ETH);
    expect(result.chainId).toBe(EvmChainIdMap.Robinhood);
    expect(result.name).toBe('robinhood');
    expect(result.displayName).toBe('Robinhood');
  });

  it('returns ETH symbol for base, mode, optimism', () => {
    expect(asEvmChainDetails(MiddlewareChainMap.BASE).symbol).toBe(
      TokenSymbolMap.ETH,
    );
    expect(asEvmChainDetails(MiddlewareChainMap.MODE).symbol).toBe(
      TokenSymbolMap.ETH,
    );
    expect(asEvmChainDetails(MiddlewareChainMap.OPTIMISM).symbol).toBe(
      TokenSymbolMap.ETH,
    );
  });

  it('throws for invalid chain', () => {
    expect(() => asEvmChainDetails('invalid')).toThrow(
      'Invalid middleware chain enum',
    );
  });
});

describe('asMiddlewareChain', () => {
  it('converts chain IDs to middleware chain enums', () => {
    expect(asMiddlewareChain(EvmChainIdMap.Gnosis)).toBe(
      MiddlewareChainMap.GNOSIS,
    );
    expect(asMiddlewareChain(EvmChainIdMap.Base)).toBe(MiddlewareChainMap.BASE);
    expect(asMiddlewareChain(EvmChainIdMap.Mode)).toBe(MiddlewareChainMap.MODE);
    expect(asMiddlewareChain(EvmChainIdMap.Optimism)).toBe(
      MiddlewareChainMap.OPTIMISM,
    );
    expect(asMiddlewareChain(EvmChainIdMap.Robinhood)).toBe(
      MiddlewareChainMap.ROBINHOOD,
    );
    expect(asMiddlewareChain(EvmChainIdMap.Polygon)).toBe(
      MiddlewareChainMap.POLYGON,
    );
  });

  it('throws for invalid chain ID', () => {
    expect(() => asMiddlewareChain(INVALID_CHAIN_ID)).toThrow(
      'Invalid chain id',
    );
  });

  it('throws for undefined', () => {
    expect(() => asMiddlewareChain(undefined)).toThrow('Invalid chain id');
  });
});

describe('getTokenDetailsFromAddress', () => {
  const olasAddressOnGnosis = GNOSIS_TOKEN_CONFIG.OLAS?.address as Address;

  it('returns native token details for AddressZero', () => {
    const details = getTokenDetailsFromAddress(
      MiddlewareChainMap.GNOSIS,
      AddressZero,
    );
    expect(details.symbol).toBe(TokenSymbolMap.XDAI);
  });

  it('returns token details for a known ERC20 address', () => {
    // OLAS on Gnosis
    const details = getTokenDetailsFromAddress(
      MiddlewareChainMap.GNOSIS,
      olasAddressOnGnosis,
    );
    expect(details.symbol).toBe(TokenSymbolMap.OLAS);
  });

  it('is case-insensitive for token address matching', () => {
    const olasAddressInLowerCase = olasAddressOnGnosis.toLowerCase() as Address;
    const details = getTokenDetailsFromAddress(
      MiddlewareChainMap.GNOSIS,
      olasAddressInLowerCase,
    );
    expect(details.symbol).toBe(TokenSymbolMap.OLAS);
  });

  it('throws for unknown token address', () => {
    expect(() =>
      getTokenDetailsFromAddress(
        MiddlewareChainMap.GNOSIS,
        UNKNOWN_TOKEN_ADDRESS,
      ),
    ).toThrow('Token details not found');
  });
});

describe('asAgentEvmChainId', () => {
  it.each([
    [MiddlewareChainMap.GNOSIS, 100],
    [MiddlewareChainMap.BASE, 8453],
    [MiddlewareChainMap.MODE, 34443],
    [MiddlewareChainMap.OPTIMISM, 10],
    [MiddlewareChainMap.POLYGON, 137],
    [MiddlewareChainMap.ROBINHOOD, 4663],
    [MiddlewareChainMap.ARBITRUM_ONE, 42161],
    [MiddlewareChainMap.CELO, 42220],
  ] as const)('converts %s, an agent chain, to %s', (chain, chainId) => {
    expect(asAgentEvmChainId(chain)).toBe(chainId);
  });

  it('has no Ethereum among the agent chains', () => {
    const agentChains = Object.values(SupportedMiddlewareChainMap).filter(
      isAgentMiddlewareChain,
    );
    expect(agentChains).not.toContain(MiddlewareChainMap.ETHEREUM);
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
