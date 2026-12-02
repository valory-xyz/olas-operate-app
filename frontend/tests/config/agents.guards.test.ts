/**
 * Tests for the defensive guards that run when config/agents.ts loads.
 *
 * Connect's template (`requiredToken` in
 * constants/serviceTemplates/service/connect.ts) throws when a chain's USDC
 * (or Robinhood's USDG) is missing. Three private helpers — getModiusUsdcConfig, getOptimusUsdcConfig,
 * and getPolystratPusdConfig — have two guarded paths each:
 *
 * 1. Throw path: if the token config is missing entirely (USDC removed from
 *    TOKEN_CONFIG), throw with a descriptive message instead of computing NaN.
 *
 * 2. Zero fallback (|| 0): if `fund_requirements[address]?.safe` is undefined
 *    (e.g. the service template has no fund_requirements for the chain), the
 *    expression falls back to 0 rather than undefined. This ensures
 *    additionalRequirements always contains a finite number.
 *
 * These are module-initialization guards (they run when the module loads),
 * so they can only be triggered by loading the module with mocked dependencies.
 * We use jest.isolateModules to reset the module registry for each test and
 * avoid cross-contamination.
 */

import { EvmChainIdMap } from '../../constants/chains';
import {
  stubConnectTemplate,
  unstubGuardMocks,
} from '../helpers/connectTemplate';

// The top-level ethers-multicall mock is hoisted and covers all require() calls
// that transitively load constants/providers.ts.
jest.mock(
  'ethers-multicall',
  () =>
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../mocks/ethersMulticall').ethersMulticallMock,
);

describe('config/agents defensive guards — throw paths', () => {
  afterEach(unstubGuardMocks);

  it('throws "Connect: USDC config not found" when a Connect chain has no USDC', () => {
    jest.isolateModules(() => {
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        const { EvmChainIdMap } = jest.requireActual(
          '../../constants/chains',
        ) as typeof import('../../constants/chains');
        // The template reads each chain's USDC from TOKEN_CONFIG.
        return {
          ...actual,
          TOKEN_CONFIG: { ...actual.TOKEN_CONFIG, [EvmChainIdMap.Celo]: {} },
        };
      });
      expect(() => jest.requireActual('../../config/agents')).toThrow(
        new Error(`Connect: USDC config not found on ${EvmChainIdMap.Celo}`),
      );
    });
  });
  it('throws "Connect: USDG config not found" when Robinhood has no USDG', () => {
    jest.isolateModules(() => {
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        return { ...actual, ROBINHOOD_TOKEN_CONFIG: {} };
      });
      expect(() => jest.requireActual('../../config/agents')).toThrow(
        new Error(
          `Connect: USDG config not found on ${EvmChainIdMap.Robinhood}`,
        ),
      );
    });
  });

  it('throws "Modius USDC config not found" when USDC is absent from MODE_TOKEN_CONFIG', () => {
    jest.isolateModules(() => {
      // Remove USDC from Mode token config to trigger the Modius guard
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        return { ...actual, MODE_TOKEN_CONFIG: {} };
      });
      // Loading the module triggers module-level initialization which calls getModiusUsdcConfig()
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      expect(() => require('../../config/agents')).toThrow(
        'Modius USDC config not found',
      );
    });
  });

  it('throws "Optimus USDC config not found" when USDC is absent from OPTIMISM_TOKEN_CONFIG', () => {
    jest.isolateModules(() => {
      // Remove USDC from Optimism token config to trigger the Optimus guard
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        return { ...actual, OPTIMISM_TOKEN_CONFIG: {} };
      });
      stubConnectTemplate();
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      expect(() => require('../../config/agents')).toThrow(
        'Optimus USDC config not found',
      );
    });
  });

  it('throws "Basius USDC config not found" when USDC is absent from BASE_TOKEN_CONFIG', () => {
    jest.isolateModules(() => {
      // Remove USDC from Base token config to trigger the Basius guard
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        return { ...actual, BASE_TOKEN_CONFIG: {} };
      });
      stubConnectTemplate();
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      expect(() => require('../../config/agents')).toThrow(
        'Basius USDC config not found',
      );
    });
  });

  it('throws "Polystrat pUSD config not found" when pUSD is absent from POLYGON_TOKEN_CONFIG', () => {
    jest.isolateModules(() => {
      // Remove pUSD from Polygon token config to trigger the Polystrat guard
      jest.mock('../../config/tokens', () => {
        const actual = jest.requireActual(
          '../../config/tokens',
        ) as typeof import('../../config/tokens');
        return { ...actual, POLYGON_TOKEN_CONFIG: {} };
      });
      stubConnectTemplate();
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      expect(() => require('../../config/agents')).toThrow(
        'Polystrat pUSD config not found',
      );
    });
  });
});

describe('config/agents || 0 fallback — missing fund_requirements', () => {
  /**
   * When the service template has no `fund_requirements` entry for the chain
   * (e.g. during testing or when a new agent type is added before the template
   * is fully configured), `?.safe` evaluates to `undefined` and the `|| 0`
   * fallback ensures additionalRequirements[chain][token] is always 0 rather
   * than undefined.
   *
   * We mock both service template modules to have empty `configurations` so
   * that all four `|| 0` branches are exercised in a single test.
   */
  it('returns 0 for additionalRequirements when service template has no fund_requirements', () => {
    jest.isolateModules(() => {
      // Mock the service templates with empty configurations — no chain-specific
      // fund_requirements, so modiusFundRequirements / optimusFundRequirements /
      // polystratFundRequirements are all undefined → ?.safe is undefined → || 0.
      jest.mock('../../constants/serviceTemplates', () => ({
        BASIUS_SERVICE_TEMPLATE: { configurations: {} },
        MODIUS_SERVICE_TEMPLATE: { configurations: {} },
        OPTIMUS_SERVICE_TEMPLATE: { configurations: {} },
      }));
      jest.mock('../../constants/serviceTemplates/service/trader', () => ({
        PREDICT_POLYMARKET_SERVICE_TEMPLATE: { configurations: {} },
      }));

      /* eslint-disable @typescript-eslint/no-var-requires */
      const { AGENT_CONFIG } =
        require('../../config/agents') as typeof import('../../config/agents');
      /* eslint-enable @typescript-eslint/no-var-requires */

      // Type helper: additionalRequirements is indexed by chain then by token symbol
      type AdditionalRequirements = Record<number, Record<string, number>>;

      // All four agents should compute 0 via the || 0 fallback
      const modiusRequirements = AGENT_CONFIG.modius
        .additionalRequirements as AdditionalRequirements;
      expect(modiusRequirements[34443].USDC).toBe(0);

      const optimusRequirements = AGENT_CONFIG.optimus
        .additionalRequirements as AdditionalRequirements;
      expect(optimusRequirements[10].USDC).toBe(0);

      // AgentMap.Basius = 'basius'
      const basiusRequirements = AGENT_CONFIG.basius
        .additionalRequirements as AdditionalRequirements;
      expect(basiusRequirements[8453].USDC).toBe(0);

      // AgentMap.Polystrat = 'polymarket_trader'
      const polystratRequirements = AGENT_CONFIG.polymarket_trader
        .additionalRequirements as AdditionalRequirements;
      expect(polystratRequirements[137]['pUSD']).toBe(0);
    });
  });
});
