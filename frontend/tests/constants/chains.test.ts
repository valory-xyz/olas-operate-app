/**
 * Tests for chain ID constants.
 *
 * Incorrect chain IDs or middleware chain name mismatches cause the frontend
 * to send requests to the wrong network or fail to look up chain configs.
 * These tests pin the exact values so a stray typo is caught immediately.
 */

import {
  asAgentEvmChainId,
  CHAIN_IMAGE_MAP,
  EvmChainIdMap,
  EvmChainName,
  isAgentEvmChainId,
  isAgentMiddlewareChain,
  isSupportedMiddlewareChain,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChainMap,
  SupportedMiddlewareChainMap,
} from '../../constants/chains';

describe('EvmChainIdMap', () => {
  it('includes Ethereum (1), Arbitrum (42161) and Celo (42220)', () => {
    expect(EvmChainIdMap.Ethereum).toBe(1);
    expect(EvmChainIdMap.Arbitrum).toBe(42161);
    expect(EvmChainIdMap.Celo).toBe(42220);
  });

  it('maps Gnosis to chain ID 100', () => {
    expect(EvmChainIdMap.Gnosis).toBe(100);
  });

  it('maps Base to chain ID 8453', () => {
    expect(EvmChainIdMap.Base).toBe(8453);
  });

  it('maps Mode to chain ID 34443', () => {
    expect(EvmChainIdMap.Mode).toBe(34443);
  });

  it('maps Optimism to chain ID 10', () => {
    expect(EvmChainIdMap.Optimism).toBe(10);
  });

  it('maps Polygon to chain ID 137', () => {
    expect(EvmChainIdMap.Polygon).toBe(137);
  });

  it('maps Robinhood to chain ID 4663', () => {
    expect(EvmChainIdMap.Robinhood).toBe(4663);
  });

  it('covers exactly the 9 chains Pearl knows', () => {
    expect(Object.keys(EvmChainIdMap)).toHaveLength(9);
  });

  it('has no duplicate chain IDs', () => {
    const ids = Object.values(EvmChainIdMap);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});

describe('EvmChainName', () => {
  it('resolves chain ID 100 to "Gnosis"', () => {
    expect(EvmChainName[100]).toBe('Gnosis');
  });

  it('resolves chain ID 8453 to "Base"', () => {
    expect(EvmChainName[8453]).toBe('Base');
  });

  it('resolves chain ID 34443 to "Mode"', () => {
    expect(EvmChainName[34443]).toBe('Mode');
  });

  it('resolves chain ID 10 to "Optimism"', () => {
    expect(EvmChainName[10]).toBe('Optimism');
  });

  it('resolves chain ID 137 to "Polygon"', () => {
    expect(EvmChainName[137]).toBe('Polygon');
  });

  it('resolves chain ID 4663 to "Robinhood"', () => {
    expect(EvmChainName[EvmChainIdMap.Robinhood]).toBe('Robinhood');
  });

  it('covers exactly 9 entries (one per EVM chain Pearl knows)', () => {
    expect(Object.keys(EvmChainName)).toHaveLength(9);
  });

  it('is consistent with EvmChainIdMap (every chain ID has a name)', () => {
    for (const [chainName, chainId] of Object.entries(EvmChainIdMap)) {
      expect(EvmChainName[chainId as keyof typeof EvmChainName]).toBe(
        chainName,
      );
    }
  });
});

describe('MiddlewareChainMap', () => {
  it('uses lowercase open-autonomy internal chain names', () => {
    expect(MiddlewareChainMap.ETHEREUM).toBe('ethereum');
    expect(MiddlewareChainMap.GOERLI).toBe('goerli');
    expect(MiddlewareChainMap.GNOSIS).toBe('gnosis');
    expect(MiddlewareChainMap.SOLANA).toBe('solana');
    expect(MiddlewareChainMap.OPTIMISM).toBe('optimism');
    expect(MiddlewareChainMap.BASE).toBe('base');
    expect(MiddlewareChainMap.MODE).toBe('mode');
    expect(MiddlewareChainMap.POLYGON).toBe('polygon');
    expect(MiddlewareChainMap.ROBINHOOD).toBe('robinhood');
    expect(MiddlewareChainMap.ARBITRUM_ONE).toBe('arbitrum_one');
    expect(MiddlewareChainMap.CELO).toBe('celo');
  });

  it('covers 11 middleware chains', () => {
    expect(Object.keys(MiddlewareChainMap)).toHaveLength(11);
  });

  it('has no duplicate string values', () => {
    const values = Object.values(MiddlewareChainMap);
    const unique = new Set(values);
    expect(unique.size).toBe(values.length);
  });
});

describe('SupportedMiddlewareChainMap', () => {
  it('maps gnosis key to "gnosis" value', () => {
    expect(SupportedMiddlewareChainMap.gnosis).toBe('gnosis');
  });

  it('maps optimism key to "optimism" value', () => {
    expect(SupportedMiddlewareChainMap.optimism).toBe('optimism');
  });

  it('maps base key to "base" value', () => {
    expect(SupportedMiddlewareChainMap.base).toBe('base');
  });

  it('maps mode key to "mode" value', () => {
    expect(SupportedMiddlewareChainMap.mode).toBe('mode');
  });

  it('maps polygon key to "polygon" value', () => {
    expect(SupportedMiddlewareChainMap.polygon).toBe('polygon');
  });

  it('covers exactly the 9 chains Pearl knows (excludes goerli, solana)', () => {
    expect(Object.keys(SupportedMiddlewareChainMap)).toHaveLength(9);
  });

  it('every value is also present in MiddlewareChainMap', () => {
    const middlewareValues = new Set(Object.values(MiddlewareChainMap));
    for (const value of Object.values(SupportedMiddlewareChainMap)) {
      expect(middlewareValues.has(value)).toBe(true);
    }
  });
});

describe('isSupportedMiddlewareChain', () => {
  it('accepts an agent-supported chain', () => {
    expect(isSupportedMiddlewareChain('polygon')).toBe(true);
  });

  it('accepts the chains Connect added and rejects an unsupported chain, an unknown string and a non-string', () => {
    expect(isSupportedMiddlewareChain('arbitrum_one')).toBe(true);
    expect(isSupportedMiddlewareChain('celo')).toBe(true);
    expect(isSupportedMiddlewareChain('solana')).toBe(false);
    expect(isSupportedMiddlewareChain('unknown')).toBe(false);
    expect(isSupportedMiddlewareChain(137)).toBe(false);
  });
});

describe('CHAIN_IMAGE_MAP', () => {
  it('provides an image path for every EvmChainId entry', () => {
    for (const chainId of Object.values(EvmChainIdMap)) {
      expect(
        CHAIN_IMAGE_MAP[chainId as keyof typeof CHAIN_IMAGE_MAP],
      ).toBeDefined();
    }
  });

  it('uses valid relative web path format for every image', () => {
    for (const imagePath of Object.values(CHAIN_IMAGE_MAP)) {
      expect(imagePath).toMatch(/^\/chains\/.*-chain\.png$/);
    }
  });

  it('assigns distinct image paths to each chain', () => {
    const paths = Object.values(CHAIN_IMAGE_MAP);
    const unique = new Set(paths);
    expect(unique.size).toBe(paths.length);
  });
});

describe('isAgentMiddlewareChain', () => {
  it('accepts an agent chain, but not Ethereum, a funding chain only', () => {
    expect(isAgentMiddlewareChain('celo')).toBe(true);
    expect(isAgentMiddlewareChain('ethereum')).toBe(false);
    expect(isAgentMiddlewareChain('solana')).toBe(false);
  });
});

describe('isAgentEvmChainId', () => {
  it('accepts an agent chain, but not Ethereum', () => {
    expect(isAgentEvmChainId(EvmChainIdMap.Celo)).toBe(true);
    expect(isAgentEvmChainId(EvmChainIdMap.Ethereum)).toBe(false);
  });
});

describe('MIDDLEWARE_CHAIN_IDS', () => {
  it('pairs each middleware chain with its chain id', () => {
    expect(MIDDLEWARE_CHAIN_IDS).toEqual({
      ethereum: 1,
      gnosis: 100,
      base: 8453,
      mode: 34443,
      optimism: 10,
      polygon: 137,
      robinhood: 4663,
      arbitrum_one: 42161,
      celo: 42220,
    });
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

  it('converts every agent middleware chain to an agent chain id', () => {
    Object.values(SupportedMiddlewareChainMap)
      .filter(isAgentMiddlewareChain)
      .forEach((chain) => {
        expect(isAgentEvmChainId(asAgentEvmChainId(chain))).toBe(true);
      });
  });
});
