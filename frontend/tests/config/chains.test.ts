/**
 * Tests for chain configuration data.
 *
 * `safeCreationThreshold` determines the minimum native token balance required
 * before the backend will attempt to create a Safe. Wrong thresholds cause:
 * - Too low → Safe creation attempted with insufficient funds → on-chain failure
 * - Too high → User told they need more funds than actually required
 *
 * These values must match what the middleware team specifies per chain.
 */

import { CHAIN_CONFIG } from '../../config/chains';
import {
  EvmChainIdMap,
  EvmChainName,
  MIDDLEWARE_CHAIN_IDS,
  MiddlewareChainMap,
} from '../../constants/chains';

jest.mock(
  'ethers-multicall',
  () =>
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../mocks/ethersMulticall').ethersMulticallMock,
);
// Break the circular dep: config/chains → @/utils → constants/index →
// constants/providers → config/chains (not yet initialized at require time).
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

describe('CHAIN_CONFIG', () => {
  it.each(Object.values(EvmChainIdMap))(
    'pairs chain %i with the middleware chain and name the central tables give it',
    (chainId) => {
      const config = CHAIN_CONFIG[chainId];
      expect(config.evmChainId).toBe(chainId);
      expect(
        MIDDLEWARE_CHAIN_IDS[
          config.middlewareChain as keyof typeof MIDDLEWARE_CHAIN_IDS
        ],
      ).toBe(chainId);
      expect(config.name).toBe(EvmChainName[chainId]);
    },
  );

  it('has an entry for every supported EVM chain', () => {
    const supportedChainIds = Object.values(EvmChainIdMap);
    expect(Object.keys(CHAIN_CONFIG)).toHaveLength(supportedChainIds.length);
  });

  it('has an entry for every chain in EvmChainIdMap', () => {
    for (const chainId of Object.values(EvmChainIdMap)) {
      expect(CHAIN_CONFIG[chainId]).toBeDefined();
    }
  });

  describe('Gnosis (chain 100)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Gnosis];

    it('name is "Gnosis"', () => {
      expect(config.name).toBe('Gnosis');
    });

    it('evmChainId is 100', () => {
      expect(config.evmChainId).toBe(100);
    });

    it('middlewareChain is "gnosis"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.GNOSIS);
    });

    it('nativeToken symbol is XDAI', () => {
      expect(config.nativeToken.symbol).toBe('XDAI');
    });

    it('safeCreationThreshold is 1.5 XDAI in wei', () => {
      // 1.5 * 10^18 = 1500000000000000000
      expect(config.safeCreationThreshold).toBe(BigInt('1500000000000000000'));
    });

    it('safeCreationThreshold is a bigint', () => {
      expect(typeof config.safeCreationThreshold).toBe('bigint');
    });
  });

  describe('Base (chain 8453)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Base];

    it('name is "Base"', () => {
      expect(config.name).toBe('Base');
    });

    it('evmChainId is 8453', () => {
      expect(config.evmChainId).toBe(8453);
    });

    it('middlewareChain is "base"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.BASE);
    });

    it('nativeToken symbol is ETH', () => {
      expect(config.nativeToken.symbol).toBe('ETH');
    });

    it('safeCreationThreshold is 0.005 ETH in wei', () => {
      expect(config.safeCreationThreshold).toBe(BigInt('5000000000000000'));
    });
  });

  describe('Mode (chain 34443)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Mode];

    it('name is "Mode"', () => {
      expect(config.name).toBe('Mode');
    });

    it('evmChainId is 34443', () => {
      expect(config.evmChainId).toBe(34443);
    });

    it('middlewareChain is "mode"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.MODE);
    });

    it('nativeToken symbol is ETH', () => {
      expect(config.nativeToken.symbol).toBe('ETH');
    });

    it('safeCreationThreshold is 0.0005 ETH in wei', () => {
      // Mode has the lowest threshold because gas fees are very cheap
      expect(config.safeCreationThreshold).toBe(BigInt('500000000000000'));
    });
  });

  describe('Optimism (chain 10)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Optimism];

    it('name is "Optimism"', () => {
      expect(config.name).toBe('Optimism');
    });

    it('evmChainId is 10', () => {
      expect(config.evmChainId).toBe(10);
    });

    it('middlewareChain is "optimism"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.OPTIMISM);
    });

    it('nativeToken symbol is ETH', () => {
      expect(config.nativeToken.symbol).toBe('ETH');
    });

    it('safeCreationThreshold is 0.005 ETH in wei', () => {
      expect(config.safeCreationThreshold).toBe(BigInt('5000000000000000'));
    });
  });

  describe('Polygon (chain 137)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Polygon];

    it('name is "Polygon"', () => {
      expect(config.name).toBe('Polygon');
    });

    it('evmChainId is 137', () => {
      expect(config.evmChainId).toBe(137);
    });

    it('middlewareChain is "polygon"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.POLYGON);
    });

    it('nativeToken symbol is POL', () => {
      expect(config.nativeToken.symbol).toBe('POL');
    });

    it('safeCreationThreshold is 16 POL in wei', () => {
      // Polygon has the highest threshold due to POL's lower USD value
      expect(config.safeCreationThreshold).toBe(BigInt('16000000000000000000'));
    });
  });

  describe.each([
    [
      EvmChainIdMap.Ethereum,
      'Ethereum',
      MiddlewareChainMap.ETHEREUM,
      'ETH',
      '20000000000000000',
    ],
    [
      EvmChainIdMap.Arbitrum,
      'Arbitrum',
      MiddlewareChainMap.ARBITRUM_ONE,
      'ETH',
      '5000000000000000',
    ],
    [
      EvmChainIdMap.Celo,
      'Celo',
      MiddlewareChainMap.CELO,
      'CELO',
      '1500000000000000000',
    ],
  ])('%s', (chainId, name, middlewareChain, nativeSymbol, threshold) => {
    const config = CHAIN_CONFIG[chainId];

    it('has its name, chain ids and native token', () => {
      expect(config.name).toBe(name);
      expect(config.evmChainId).toBe(chainId);
      expect(config.middlewareChain).toBe(middlewareChain);
      expect(config.nativeToken.symbol).toBe(nativeSymbol);
    });

    it('safeCreationThreshold matches the middleware in wei', () => {
      expect(config.safeCreationThreshold).toBe(BigInt(threshold));
    });
  });

  describe.each([
    [
      'ARBITRUM_ONE_RPC',
      EvmChainIdMap.Arbitrum,
      'https://proxy.autonolas.tech/pearl/arbitrum-rpc',
    ],
    [
      'BASE_RPC',
      EvmChainIdMap.Base,
      'https://proxy.autonolas.tech/pearl/base-rpc',
    ],
    [
      'CELO_RPC',
      EvmChainIdMap.Celo,
      'https://proxy.autonolas.tech/pearl/celo-rpc',
    ],
    [
      'ETHEREUM_RPC',
      EvmChainIdMap.Ethereum,
      'https://proxy.autonolas.tech/pearl/ethereum-rpc',
    ],
    [
      'GNOSIS_RPC',
      EvmChainIdMap.Gnosis,
      'https://proxy.autonolas.tech/pearl/gnosis-rpc',
    ],
    ['MODE_RPC', EvmChainIdMap.Mode, 'https://mainnet.mode.network'],
    [
      'OPTIMISM_RPC',
      EvmChainIdMap.Optimism,
      'https://proxy.autonolas.tech/pearl/optimism-rpc',
    ],
    [
      'POLYGON_RPC',
      EvmChainIdMap.Polygon,
      'https://proxy.autonolas.tech/pearl/polygon-rpc',
    ],
    [
      'ROBINHOOD_RPC',
      EvmChainIdMap.Robinhood,
      'https://proxy.autonolas.tech/pearl/robinhood-rpc',
    ],
  ])('%s', (envVar, chainId, fallback) => {
    const setEnv = (value: string | undefined) => {
      if (value === undefined) delete process.env[envVar];
      else process.env[envVar] = value;
    };
    const original = process.env[envVar];
    afterEach(() => setEnv(original));

    const rpcWith = (value: string | undefined) => {
      setEnv(value);
      let rpc: string | undefined;
      jest.isolateModules(() => {
        rpc = (
          jest.requireActual(
            '../../config/chains',
          ) as typeof import('../../config/chains')
        ).CHAIN_CONFIG[chainId].rpc;
      });
      return rpc;
    };

    it("falls back to the middleware's default when unset", () => {
      expect(rpcWith(undefined)).toBe(fallback);
    });

    it('uses the env value when set', () => {
      expect(rpcWith('https://rpc.example')).toBe('https://rpc.example');
    });

    it("falls back to the middleware's default when blank", () => {
      expect(rpcWith('')).toBe(fallback);
    });
  });

  describe('Robinhood (chain 4663)', () => {
    const config = CHAIN_CONFIG[EvmChainIdMap.Robinhood];

    it('name is "Robinhood"', () => {
      expect(config.name).toBe('Robinhood');
    });

    it('evmChainId is 4663', () => {
      expect(config.evmChainId).toBe(4663);
    });

    it('middlewareChain is "robinhood"', () => {
      expect(config.middlewareChain).toBe(MiddlewareChainMap.ROBINHOOD);
    });

    it('nativeToken symbol is ETH', () => {
      expect(config.nativeToken.symbol).toBe('ETH');
    });

    it('safeCreationThreshold is 0.005 ETH in wei', () => {
      // Mirrors the middleware DEFAULT_EOA_TOPUPS_WITHOUT_SAFE (2 × 0.0025 ETH),
      // the same profile as Base and Optimism.
      expect(config.safeCreationThreshold).toBe(BigInt('5000000000000000'));
    });

    it('safeCreationThreshold matches Base (same middleware top-up profile)', () => {
      expect(config.safeCreationThreshold).toBe(
        CHAIN_CONFIG[EvmChainIdMap.Base].safeCreationThreshold,
      );
    });
  });

  describe('cross-chain consistency', () => {
    it('every chain config has a non-empty string name', () => {
      for (const config of Object.values(CHAIN_CONFIG)) {
        expect(typeof config.name).toBe('string');
        expect(config.name.length).toBeGreaterThan(0);
      }
    });

    it('every chain config safeCreationThreshold is a positive bigint', () => {
      for (const config of Object.values(CHAIN_CONFIG)) {
        expect(typeof config.safeCreationThreshold).toBe('bigint');
        expect(config.safeCreationThreshold).toBeGreaterThan(BigInt(0));
      }
    });

    it('evmChainId in each config matches the key it is stored under', () => {
      for (const [chainIdKey, config] of Object.entries(CHAIN_CONFIG)) {
        expect(config.evmChainId).toBe(Number(chainIdKey));
      }
    });

    it('Mode has a lower safeCreationThreshold than Base and Optimism (cheaper gas)', () => {
      expect(
        CHAIN_CONFIG[EvmChainIdMap.Mode].safeCreationThreshold,
      ).toBeLessThan(CHAIN_CONFIG[EvmChainIdMap.Base].safeCreationThreshold);
      expect(
        CHAIN_CONFIG[EvmChainIdMap.Mode].safeCreationThreshold,
      ).toBeLessThan(
        CHAIN_CONFIG[EvmChainIdMap.Optimism].safeCreationThreshold,
      );
    });
  });
});
