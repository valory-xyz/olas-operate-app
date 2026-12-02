/**
 * Tests for Connect's `FUND_REQUIREMENTS` env var.
 *
 * Connect parses it at startup and refuses to start on any entry that is not
 * exactly `{ threshold, topup }` with whole wei amounts, so a malformed entry
 * stops every Connect instance on that chain rather than just one alert.
 */

import { ethers } from 'ethers';

import {
  ARBITRUM_TOKEN_CONFIG,
  BASE_TOKEN_CONFIG,
  CELO_TOKEN_CONFIG,
  ETHEREUM_TOKEN_CONFIG,
  OPTIMISM_TOKEN_CONFIG,
  POLYGON_TOKEN_CONFIG,
  ROBINHOOD_TOKEN_CONFIG,
  TOKEN_CONFIG,
  TokenSymbolMap,
} from '../../../config/tokens';
import { EnvProvisionMap, MiddlewareChainMap } from '../../../constants';
import {
  CONNECT_FUND_REQUIREMENTS,
  CONNECT_SERVICE_TEMPLATE,
  CONNECT_USDC_AGENT_CHAIN_IDS,
  CONNECT_USDC_CHAINS,
  connectFundRequirementsFor,
} from '../../../constants/serviceTemplates/service/connect';
import { asEvmChainId } from '../../../utils/middlewareHelpers';

type Requirement = Record<string, unknown>;

// Read from the value Connect actually receives, not from the constant behind it.
const sent: Record<
  string,
  Record<string, Record<string, Requirement>>
> = JSON.parse(CONNECT_SERVICE_TEMPLATE.env_variables.FUND_REQUIREMENTS.value);

const entries = Object.entries(sent).flatMap(([chain, roles]) =>
  Object.entries(roles).flatMap(([role, assets]) =>
    Object.entries(assets).map(([asset, requirement]) => ({
      chain,
      role: role as 'agent' | 'safe',
      asset,
      requirement,
    })),
  ),
);

const NATIVE = ethers.constants.AddressZero;
const wei = (ether: string) => ethers.utils.parseEther(ether).toString();

describe('CONNECT_FUND_REQUIREMENTS', () => {
  it('gives every asset exactly a threshold and a topup in whole wei', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const { requirement } of entries) {
      expect(Object.keys(requirement).sort()).toEqual(['threshold', 'topup']);
      expect(requirement.threshold).toMatch(/^\d+$/);
      expect(requirement.topup).toMatch(/^\d+$/);
    }
  });

  it('tops up to the initial funding amount in the template configurations', () => {
    for (const { chain, role, asset, requirement } of entries) {
      const initial =
        CONNECT_SERVICE_TEMPLATE.configurations[
          chain as keyof typeof CONNECT_SERVICE_TEMPLATE.configurations
        ]?.fund_requirements[asset as `0x${string}`]?.[role];
      expect({ chain, role, asset, topup: requirement.topup }).toEqual({
        chain,
        role,
        asset,
        topup: initial,
      });
    }
  });

  it('never sets a threshold above its topup', () => {
    for (const { requirement } of entries) {
      expect(BigInt(requirement.threshold as string)).toBeLessThanOrEqual(
        BigInt(requirement.topup as string),
      );
    }
  });

  it('is the template value and narrows to one chain per instance', () => {
    expect(
      JSON.parse(
        CONNECT_SERVICE_TEMPLATE.env_variables.FUND_REQUIREMENTS.value,
      ),
    ).toEqual(CONNECT_FUND_REQUIREMENTS);
    expect(
      JSON.parse(connectFundRequirementsFor(MiddlewareChainMap.GNOSIS)),
    ).toEqual({
      [MiddlewareChainMap.GNOSIS]:
        CONNECT_FUND_REQUIREMENTS[MiddlewareChainMap.GNOSIS],
    });
  });
});

describe('Connect on Gnosis and Robinhood', () => {
  it('alerts on Gnosis at 1/5 of each top-up', () => {
    expect(CONNECT_FUND_REQUIREMENTS[MiddlewareChainMap.GNOSIS]).toEqual({
      agent: { [NATIVE]: { threshold: wei('0.01'), topup: wei('0.05') } },
      safe: { [NATIVE]: { threshold: wei('1'), topup: wei('5') } },
    });
  });

  it("alerts on Robinhood only for the agent's gas, at 1/5, and tops up the Safe's ETH and USDG", () => {
    const usdg = ROBINHOOD_TOKEN_CONFIG[TokenSymbolMap.USDG];
    expect(CONNECT_FUND_REQUIREMENTS[MiddlewareChainMap.ROBINHOOD]).toEqual({
      agent: { [NATIVE]: { threshold: wei('0.00004'), topup: wei('0.0002') } },
      safe: {
        [NATIVE]: { threshold: '0', topup: wei('0.0005') },
        [usdg!.address!]: {
          threshold: '0',
          topup: ethers.utils.parseUnits('5', usdg!.decimals).toString(),
        },
      },
    });
  });
});

describe('Connect on the native-plus-USDC chains', () => {
  it('runs on every one of them but funding-only Ethereum', () => {
    expect(CONNECT_USDC_AGENT_CHAIN_IDS).toEqual([137, 42220, 42161, 10, 8453]);
  });

  it.each(CONNECT_USDC_CHAINS)(
    "funds the Safe on %s with that chain's own USDC",
    (chain) => {
      const usdc = TOKEN_CONFIG[asEvmChainId(chain)][TokenSymbolMap.USDC];
      const configurations: Partial<
        Record<string, { fund_requirements?: object }>
      > = CONNECT_SERVICE_TEMPLATE.configurations;

      expect(Object.keys(sent[chain].safe)).toContain(usdc?.address);
      expect(
        Object.keys(configurations[chain]?.fund_requirements ?? {}),
      ).toContain(usdc?.address);
    },
  );

  const FIVE_USDC = '5000000';

  it.each([
    [MiddlewareChainMap.POLYGON, POLYGON_TOKEN_CONFIG, '8', '1.6', '15', '3'],
    [
      MiddlewareChainMap.ETHEREUM,
      ETHEREUM_TOKEN_CONFIG,
      '0.0015',
      '0.0003',
      '0.004',
      '0.0008',
    ],
    [MiddlewareChainMap.CELO, CELO_TOKEN_CONFIG, '6', '1.2', '15', '3'],
    [
      MiddlewareChainMap.ARBITRUM_ONE,
      ARBITRUM_TOKEN_CONFIG,
      '0.0002',
      '0.00004',
      '0.0005',
      '0.0001',
    ],
    [
      MiddlewareChainMap.OPTIMISM,
      OPTIMISM_TOKEN_CONFIG,
      '0.0002',
      '0.00004',
      '0.0005',
      '0.0001',
    ],
    [
      MiddlewareChainMap.BASE,
      BASE_TOKEN_CONFIG,
      '0.0002',
      '0.00004',
      '0.0005',
      '0.0001',
    ],
  ])(
    'asks %s for its native token and 5 USDC, alerting at 1/5',
    (chain, tokens, agent, agentThreshold, safe, safeThreshold) => {
      const usdc = tokens[TokenSymbolMap.USDC]?.address as string;
      expect(
        CONNECT_SERVICE_TEMPLATE.configurations[chain]?.fund_requirements,
      ).toEqual({
        [NATIVE]: { agent: wei(agent), safe: wei(safe) },
        [usdc]: { agent: '0', safe: FIVE_USDC },
      });
      expect(CONNECT_FUND_REQUIREMENTS[chain]).toEqual({
        agent: {
          [NATIVE]: { threshold: wei(agentThreshold), topup: wei(agent) },
        },
        safe: {
          [NATIVE]: { threshold: wei(safeThreshold), topup: wei(safe) },
          [usdc]: { threshold: '1000000', topup: FIVE_USDC },
        },
      });
    },
  );

  it('gives every configured chain its own ledger RPC, named for the chain', () => {
    const { configurations, env_variables } = CONNECT_SERVICE_TEMPLATE;
    const ledgers = Object.entries(env_variables)
      .filter(([key]) => key.endsWith('_LEDGER_RPC'))
      .map(([key, variable]) => [key, variable.name]);
    expect(Object.fromEntries(ledgers)).toEqual({
      POLYGON_LEDGER_RPC: 'Polygon ledger RPC',
      ETHEREUM_LEDGER_RPC: 'Ethereum ledger RPC',
      CELO_LEDGER_RPC: 'Celo ledger RPC',
      ARBITRUM_ONE_LEDGER_RPC: 'Arbitrum ledger RPC',
      OPTIMISM_LEDGER_RPC: 'Optimism ledger RPC',
      BASE_LEDGER_RPC: 'Base ledger RPC',
      GNOSIS_LEDGER_RPC: 'Gnosis ledger RPC',
      ROBINHOOD_LEDGER_RPC: 'Robinhood ledger RPC',
    });
    expect(ledgers).toHaveLength(Object.keys(configurations).length);
  });

  it.each([
    'ETHEREUM_LEDGER_RPC',
    'CELO_LEDGER_RPC',
    'ARBITRUM_ONE_LEDGER_RPC',
    'OPTIMISM_LEDGER_RPC',
    'BASE_LEDGER_RPC',
  ])('declares %s as computed by the middleware', (key) => {
    expect(CONNECT_SERVICE_TEMPLATE.env_variables[key]?.provision_type).toBe(
      EnvProvisionMap.COMPUTED,
    );
  });
});

describe("Connect's staking env vars", () => {
  // The middleware fills these at deploy only for COMPUTED vars; without one,
  // Connect never learns it is staked.
  it.each([
    'STAKING_CONTRACT_ADDRESS',
    'ACTIVITY_CHECKER_CONTRACT_ADDRESS',
    'SERVICE_ID',
  ])('declares %s as computed by the middleware', (key) => {
    const variables: Record<string, { provision_type: string }> =
      CONNECT_SERVICE_TEMPLATE.env_variables;
    expect(variables[key]?.provision_type).toBe(EnvProvisionMap.COMPUTED);
  });
});
