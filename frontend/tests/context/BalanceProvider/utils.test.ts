import { BigNumber } from 'ethers';

import {
  TOKEN_CONFIG,
  TokenSymbolMap,
  TokenType,
} from '../../../config/tokens';
import {
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChainMap,
} from '../../../constants/chains';
import { SERVICE_REGISTRY_L2_SERVICE_STATE } from '../../../constants/serviceRegistryL2ServiceState';
import {
  AgentWallet,
  MasterWallet,
  WALLET_OWNER,
  WALLET_TYPE,
} from '../../../constants/wallet';
import {
  getCrossChainBalances,
  mergeChainRead,
} from '../../../context/BalanceProvider/utils';
import { StakedAgentService } from '../../../service/agents/shared-services/StakedAgentService';
import { ChainBalances, WalletBalance } from '../../../types/Balance';
import { MiddlewareServiceResponse } from '../../../types/Service';
import {
  AGENT_KEY_ADDRESS,
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
  makeMasterEoa,
  makeMasterSafe,
  MOCK_MULTISIG_ADDRESS,
  MOCK_SERVICE_CONFIG_ID_3,
  SECOND_SAFE_ADDRESS,
} from '../../helpers/factories';

const mockBalanceOf = jest.fn(() => 'balanceOf-call');

jest.mock('ethers-multicall', () => ({
  setMulticallAddress: jest.fn(),
  Provider: jest.fn().mockImplementation(() => ({})),
  Contract: jest.fn().mockImplementation((address: string) => {
    // As the real multicall does, refuse a mixed-case address with a wrong checksum.
    jest.requireActual('ethers').utils.getAddress(address);
    return { balanceOf: mockBalanceOf };
  }),
}));

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../service/agents/shared-services/StakedAgentService', () => ({
  StakedAgentService: {
    getServiceRegistryInfo: jest.fn(),
  },
}));

// --- Mock provider setup ---

const mockGetBalance = jest.fn();
const mockMulticallAll = jest.fn();

const mockProvider = {
  getBalance: mockGetBalance,
};

const mockMulticallProvider = {
  all: mockMulticallAll,
};

type ProviderEntry = [
  string,
  {
    provider: typeof mockProvider;
    multicallProvider: typeof mockMulticallProvider;
  },
];

/** Override the providers import at module level */
let mockProviders: ProviderEntry[] = [];
jest.mock('../../../config/providers', () => ({
  get providers() {
    return mockProviders;
  },
}));

const mockGetServiceRegistryInfo =
  StakedAgentService.getServiceRegistryInfo as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockProviders = [];
});

// --- Helpers ---

const readZeroes = async (calls: unknown[]) =>
  calls.map(() => BigNumber.from(0));

/**
 * Sets up mockProviders with a single chain entry.
 */
const setupSingleChainProvider = (evmChainId: number) => {
  mockProviders = [
    [
      String(evmChainId),
      { provider: mockProvider, multicallProvider: mockMulticallProvider },
    ],
  ];
};

/**
 * Makes a minimal MiddlewareServiceResponse for staking tests.
 */
const makeMiddlewareService = (
  overrides: Partial<MiddlewareServiceResponse> & {
    token?: number | null;
    multisig?: string;
    middlewareChain?: string;
  } = {},
): MiddlewareServiceResponse => {
  const chain = overrides.middlewareChain ?? MiddlewareChainMap.GNOSIS;
  return {
    service_public_id: 'valory/trader:0.1.0',
    service_config_id: overrides.service_config_id ?? DEFAULT_SERVICE_CONFIG_ID,
    version: 1,
    name: 'Trader Agent',
    description: 'Trader agent',
    hash: 'bafybeib5hmzpf7cmxyfevq65tk22fjvlothjskw7nacgh4ervgs5mos7ra',
    hash_history: {},
    agent_release: {
      is_aea: true,
      repository: { owner: 'valory-xyz', name: 'trader', version: 'v0.31.7' },
    },
    home_chain: chain as MiddlewareServiceResponse['home_chain'],
    keys: [
      {
        address: AGENT_KEY_ADDRESS,
        private_key: 'key',
        ledger: MiddlewareChainMap.ETHEREUM,
      },
    ],
    chain_configs: {
      [chain]: {
        ledger_config: {
          rpc: 'http://localhost:8545',
          chain: chain as MiddlewareServiceResponse['home_chain'],
        },
        chain_data: {
          instances: [],
          token: ('token' in overrides
            ? (overrides.token ?? undefined)
            : 42) as number,
          multisig: (overrides.multisig ??
            MOCK_MULTISIG_ADDRESS) as `0x${string}`,
          on_chain_state: 4,
          staked: true,
          user_params: {
            agent_id: 1,
            cost_of_bond: '10000000000000000',
            fund_requirements: {},
            nft: 'bafybeig',
            staking_program_id: 'pearl_beta' as never,
            threshold: 1,
            use_mech_marketplace: false,
            use_staking: true,
          },
        },
      },
    },
    env_variables: {},
    ...overrides,
  };
};

/** Reads all chains and puts what each of them returned together. */
const readBalances = async (
  params: Omit<Parameters<typeof getCrossChainBalances>[0], 'onChainSettled'>,
) => {
  const reads = new Map<EvmChainId, ChainBalances | null>();
  await getCrossChainBalances({
    ...params,
    onChainSettled: (chainId, balances) => reads.set(chainId, balances),
  });
  const good = [...reads].filter(([, balances]) => balances !== null);
  return {
    readChains: good.map(([chainId]) => chainId),
    walletBalances: good.flatMap(([, balances]) => balances!.walletBalances),
    stakedBalances: good.flatMap(([, balances]) => balances!.stakedBalances),
  };
};

const readWalletBalances = async (masterWallets: MasterWallet[]) => {
  const { walletBalances, readChains } = await readBalances({
    services: [],
    masterWallets,
  });
  return { balances: walletBalances, readChains };
};

// --- Tests ---

describe('getCrossChainBalances, wallet balances', () => {
  describe('wallet filtering per chain', () => {
    it('includes EOA wallets on every chain', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from('1000000000000000000'));
      // Multicall for ERC20 tokens — return zero for each wallet
      mockMulticallAll.mockImplementation(readZeroes);

      const eoa = makeMasterEoa();
      const { balances: result } = await readWalletBalances([eoa]);

      // Should have native + ERC20/wrapped entries for the EOA
      expect(result.length).toBeGreaterThan(0);
      const nativeResult = result.find((r) => r.isNative);
      expect(nativeResult).toBeDefined();
      expect(nativeResult!.walletAddress).toBe(DEFAULT_EOA_ADDRESS);
      expect(nativeResult!.evmChainId).toBe(EvmChainIdMap.Gnosis);
    });

    it('includes Safe wallet only on its matching chain', async () => {
      // Setup two chains
      const gnosisProvider = {
        getBalance: jest
          .fn()
          .mockResolvedValue(BigNumber.from('2000000000000000000')),
      };
      const baseProvider = {
        getBalance: jest
          .fn()
          .mockResolvedValue(BigNumber.from('3000000000000000000')),
      };
      const gnosisMulticall = {
        all: jest.fn(readZeroes),
      };
      const baseMulticall = {
        all: jest.fn(readZeroes),
      };

      mockProviders = [
        [
          String(EvmChainIdMap.Gnosis),
          { provider: gnosisProvider, multicallProvider: gnosisMulticall },
        ],
        [
          String(EvmChainIdMap.Base),
          { provider: baseProvider, multicallProvider: baseMulticall },
        ],
      ] as unknown as ProviderEntry[];

      const gnosisSafe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const { balances: result } = await readWalletBalances([gnosisSafe]);

      // Should have results on Gnosis (native balance fetched)
      expect(gnosisProvider.getBalance).toHaveBeenCalledTimes(1);

      // Should NOT fetch balance on Base (Safe not on that chain)
      expect(baseProvider.getBalance).not.toHaveBeenCalled();

      const gnosisResults = result.filter(
        (r) => r.evmChainId === EvmChainIdMap.Gnosis,
      );
      const baseResults = result.filter(
        (r) => r.evmChainId === EvmChainIdMap.Base,
      );
      expect(gnosisResults.length).toBeGreaterThan(0);
      expect(baseResults.length).toBe(0);
    });
  });

  describe('native balance fetching', () => {
    it('fetches native balance and formats correctly', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      const oneEther = BigNumber.from('1000000000000000000');
      mockGetBalance.mockResolvedValue(oneEther);
      // Multicall for non-native tokens
      mockMulticallAll.mockImplementation(readZeroes);

      const eoa = makeMasterEoa();
      const { balances: result } = await readWalletBalances([eoa]);

      const nativeBalance = result.find((r) => r.isNative);
      expect(nativeBalance).toBeDefined();
      expect(nativeBalance!.balance).toBe(1);
      expect(nativeBalance!.balanceString).toBe('1.0');
      expect(nativeBalance!.isNative).toBe(true);

      // Verify native token symbol matches chain config
      const gnosisTokens = TOKEN_CONFIG[EvmChainIdMap.Gnosis];
      const nativeToken = Object.values(gnosisTokens).find(
        (t) => t.tokenType === TokenType.NativeGas,
      );
      expect(nativeBalance!.symbol).toBe(nativeToken!.symbol);
    });
  });

  describe('ERC20 / wrapped token balance fetching', () => {
    it('fetches ERC20 balances via multicall', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));

      const gnosisTokens = TOKEN_CONFIG[EvmChainIdMap.Gnosis];
      const erc20Tokens = Object.values(gnosisTokens).filter(
        (t) =>
          t.tokenType === TokenType.Erc20 || t.tokenType === TokenType.Wrapped,
      );

      // Return a balance per ERC20/wrapped token call (one wallet)
      const erc20Balances = erc20Tokens.map(() =>
        BigNumber.from('5000000000000000000'),
      );
      mockMulticallAll.mockResolvedValue(erc20Balances);

      const eoa = makeMasterEoa();
      const { balances: result } = await readWalletBalances([eoa]);

      const erc20Results = result.filter((r) => !r.isNative);
      expect(erc20Results.length).toBe(erc20Tokens.length);

      for (const erc20Result of erc20Results) {
        expect(erc20Result.walletAddress).toBe(DEFAULT_EOA_ADDRESS);
        expect(erc20Result.evmChainId).toBe(EvmChainIdMap.Gnosis);
        expect(erc20Result.isNative).toBe(false);
      }
    });

    it('shows USDC on Ethereum, and USDG after it in the list', async () => {
      setupSingleChainProvider(EvmChainIdMap.Ethereum);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll
        .mockResolvedValueOnce([BigNumber.from(0)]) // OLAS
        .mockResolvedValueOnce([BigNumber.from(5_000_000)]) // USDC
        .mockResolvedValueOnce([BigNumber.from(7_000_000)]); // USDG

      const { balances: result } = await readWalletBalances([makeMasterEoa()]);

      expect(
        result
          .filter(({ isNative }) => !isNative)
          .map(({ symbol, balanceString }) => [symbol, balanceString]),
      ).toEqual([
        [TokenSymbolMap.OLAS, '0.0'],
        [TokenSymbolMap.USDC, '5.0'],
        [TokenSymbolMap.USDG, '7.0'],
      ]);
    });

    it('marks wrapped tokens with isWrappedToken flag', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));

      const gnosisTokens = TOKEN_CONFIG[EvmChainIdMap.Gnosis];
      const nonNativeTokens = Object.values(gnosisTokens).filter(
        (t) =>
          t.tokenType === TokenType.Erc20 || t.tokenType === TokenType.Wrapped,
      );
      mockMulticallAll.mockResolvedValue(
        nonNativeTokens.map(() => BigNumber.from('1000000000000000000')),
      );

      const eoa = makeMasterEoa();
      const { balances: result } = await readWalletBalances([eoa]);

      const wrappedTokenConfigs = Object.values(gnosisTokens).filter(
        (t) => t.tokenType === TokenType.Wrapped,
      );
      const wrappedResults = result.filter((r) => r.isWrappedToken);
      expect(wrappedResults.length).toBe(wrappedTokenConfigs.length);

      for (const wr of wrappedResults) {
        expect(wr.isWrappedToken).toBe(true);
        const matchingConfig = wrappedTokenConfigs.find(
          (c) => c.symbol === wr.symbol,
        );
        expect(matchingConfig).toBeDefined();
      }
    });

    it('respects token decimals for formatting', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));

      const gnosisTokens = TOKEN_CONFIG[EvmChainIdMap.Gnosis];
      const nonNativeTokens = Object.values(gnosisTokens).filter(
        (t) =>
          t.tokenType === TokenType.Erc20 || t.tokenType === TokenType.Wrapped,
      );

      // Find a 6-decimal token (USDC.e on Gnosis)
      const sixDecimalToken = nonNativeTokens.find((t) => t.decimals === 6);

      // Return 1 unit (10^decimals raw) per token, per wallet (1 wallet here).
      // Each non-native token triggers a separate multicall.all() call.
      for (const t of nonNativeTokens) {
        mockMulticallAll.mockResolvedValueOnce([
          BigNumber.from(10).pow(t.decimals),
        ]);
      }

      const eoa = makeMasterEoa();
      const { balances: result } = await readWalletBalances([eoa]);

      // Gnosis always has a 6-decimal token (USDC.e)
      expect(sixDecimalToken).toBeDefined();
      const sixDecimalResult = result.find(
        (r) => r.symbol === sixDecimalToken!.symbol,
      );
      expect(sixDecimalResult).toBeDefined();
      // 10^6 / 10^6 = 1.0
      expect(sixDecimalResult!.balance).toBe(1);
    });
  });

  describe('multiple wallets', () => {
    it('fetches balances for both EOA and Safe wallets', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      // Two wallets => two getBalance calls
      mockGetBalance.mockResolvedValue(BigNumber.from('1000000000000000000'));
      // Multicall returns balances for 2 wallets per call
      mockMulticallAll.mockImplementation(readZeroes);

      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const { balances: result } = await readWalletBalances([eoa, safe]);

      // Both wallets should have native balance entries
      const nativeResults = result.filter((r) => r.isNative);
      expect(nativeResults).toHaveLength(2);
      const walletAddresses = nativeResults.map((r) => r.walletAddress);
      expect(walletAddresses).toContain(DEFAULT_EOA_ADDRESS);
      expect(walletAddresses).toContain(DEFAULT_SAFE_ADDRESS);
    });
  });

  describe('empty wallets', () => {
    it('returns empty array when no wallets provided', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      const { balances: result } = await readWalletBalances([]);
      expect(result).toEqual([]);
    });
  });

  describe('a balance that cannot be read', () => {
    const ONE = BigNumber.from('1000000000000000000');
    const readWith = (
      gnosisGetBalance: jest.Mock,
      gnosisMulticall: jest.Mock,
    ) => {
      const working = {
        provider: { getBalance: jest.fn().mockResolvedValue(ONE) },
        multicallProvider: { all: jest.fn().mockResolvedValue([ONE]) },
      };
      mockProviders = [
        [
          String(EvmChainIdMap.Gnosis),
          {
            provider: { getBalance: gnosisGetBalance },
            multicallProvider: { all: gnosisMulticall },
          },
        ],
        [String(EvmChainIdMap.Base), working],
      ] as unknown as ProviderEntry[];
      return readWalletBalances([makeMasterEoa()]);
    };

    it.each([
      [
        'native balance',
        jest.fn().mockRejectedValue(new Error('RPC error')),
        jest.fn().mockResolvedValue([ONE]),
      ],
      [
        'one token',
        jest.fn().mockResolvedValue(ONE),
        jest
          .fn()
          .mockResolvedValueOnce([ONE])
          .mockRejectedValueOnce(new Error('RPC error'))
          .mockResolvedValue([ONE]),
      ],
    ])(
      'leaves out the whole chain when its %s fails, and keeps the others',
      async (_, getBalance, multicall) => {
        const { balances, readChains } = await readWith(getBalance, multicall);

        expect(readChains).toEqual([EvmChainIdMap.Base]);
        expect(balances.length).toBeGreaterThan(0);
        expect(
          balances.every(({ evmChainId }) => evmChainId === EvmChainIdMap.Base),
        ).toBe(true);
      },
    );
  });
});

describe('getCrossChainBalances', () => {
  describe('successful orchestration', () => {
    it('returns wallet balances and staked balances', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from('1000000000000000000'));
      mockMulticallAll.mockImplementation(readZeroes);

      mockGetServiceRegistryInfo.mockResolvedValue({
        bondValue: 10,
        depositValue: 20,
        serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed,
      });

      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);
      const service = makeMiddlewareService();

      const result = await readBalances({
        services: [service],
        masterWallets: [eoa, safe],
      });

      expect(result.walletBalances.length).toBeGreaterThan(0);
      expect(result.stakedBalances).toHaveLength(1);
      expect(result.stakedBalances[0].olasBondBalance).toBe(10);
      expect(result.stakedBalances[0].olasDepositBalance).toBe(20);
      expect(result.stakedBalances[0].serviceConfigId).toBe(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });

    it('includes serviceWallets in wallet balance fetching', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from('500000000000000000'));
      mockMulticallAll.mockImplementation(readZeroes);
      mockGetServiceRegistryInfo.mockResolvedValue({
        bondValue: 0,
        depositValue: 0,
        serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.NonExistent,
      });

      const eoa = makeMasterEoa();
      const agentEoa: AgentWallet = {
        address: AGENT_KEY_ADDRESS,
        type: WALLET_TYPE.EOA,
        owner: WALLET_OWNER.Agent,
      };
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [makeMiddlewareService()],
        masterWallets: [eoa, safe],
        serviceWallets: [agentEoa],
      });

      // Both EOA + agentEoa + safe should be fetched
      const nativeResults = result.walletBalances.filter((r) => r.isNative);
      const walletAddresses = nativeResults.map((r) => r.walletAddress);
      expect(walletAddresses).toContain(DEFAULT_EOA_ADDRESS);
      expect(walletAddresses).toContain(AGENT_KEY_ADDRESS);
      expect(walletAddresses).toContain(DEFAULT_SAFE_ADDRESS);
    });
  });

  describe('filters masterSafes correctly', () => {
    it('passes only Safe wallets as masterSafeAddresses for staked balances', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);
      mockGetServiceRegistryInfo.mockResolvedValue({
        bondValue: 5,
        depositValue: 10,
        serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed,
      });

      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      await readBalances({
        services: [makeMiddlewareService()],
        masterWallets: [eoa, safe],
      });

      // StakedAgentService should be called with the safe address (not the EOA)
      expect(mockGetServiceRegistryInfo).toHaveBeenCalledWith(
        DEFAULT_SAFE_ADDRESS,
        42, // token from makeMiddlewareService
        EvmChainIdMap.Gnosis,
      );
    });
  });

  it("leaves out the service's whole chain when its staked balance cannot be read", async () => {
    setupSingleChainProvider(EvmChainIdMap.Gnosis);
    mockGetBalance.mockResolvedValue(BigNumber.from('1000000000000000000'));
    mockMulticallAll.mockImplementation(readZeroes);
    mockGetServiceRegistryInfo.mockRejectedValue(new Error('Registry error'));

    const result = await readBalances({
      services: [makeMiddlewareService()],
      masterWallets: [makeMasterEoa(), makeMasterSafe(EvmChainIdMap.Gnosis)],
    });

    expect(result).toEqual({
      readChains: [],
      walletBalances: [],
      stakedBalances: [],
    });
  });

  describe('correctBondDepositByServiceState (tested indirectly)', () => {
    it.each([
      {
        name: 'NonExistent',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.NonExistent,
        expectedBond: 0,
        expectedDeposit: 0,
      },
      {
        name: 'PreRegistration',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.PreRegistration,
        expectedBond: 0,
        expectedDeposit: 0,
      },
      {
        name: 'ActiveRegistration',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.ActiveRegistration,
        expectedBond: 0,
        expectedDeposit: 200,
      },
      {
        name: 'FinishedRegistration',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.FinishedRegistration,
        expectedBond: 100,
        expectedDeposit: 200,
      },
      {
        name: 'Deployed',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed,
        expectedBond: 100,
        expectedDeposit: 200,
      },
      {
        name: 'TerminatedBonded',
        state: SERVICE_REGISTRY_L2_SERVICE_STATE.TerminatedBonded,
        expectedBond: 100,
        expectedDeposit: 0,
      },
    ])(
      '$name state: bond=$expectedBond, deposit=$expectedDeposit',
      async ({ state, expectedBond, expectedDeposit }) => {
        setupSingleChainProvider(EvmChainIdMap.Gnosis);
        mockGetBalance.mockResolvedValue(BigNumber.from(0));
        mockMulticallAll.mockImplementation(readZeroes);

        mockGetServiceRegistryInfo.mockResolvedValue({
          bondValue: 100,
          depositValue: 200,
          serviceState: state,
        });

        const eoa = makeMasterEoa();
        const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

        const result = await readBalances({
          services: [makeMiddlewareService()],
          masterWallets: [eoa, safe],
        });

        expect(result.stakedBalances).toHaveLength(1);
        expect(result.stakedBalances[0].olasBondBalance).toBe(expectedBond);
        expect(result.stakedBalances[0].olasDepositBalance).toBe(
          expectedDeposit,
        );
      },
    );

    it('unknown state: keeps both unchanged and logs error', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      mockGetServiceRegistryInfo.mockResolvedValue({
        bondValue: 100,
        depositValue: 200,
        serviceState: 99, // invalid state
      });

      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await readBalances({
        services: [makeMiddlewareService()],
        masterWallets: [eoa, safe],
      });

      expect(result.stakedBalances).toHaveLength(1);
      expect(result.stakedBalances[0].olasBondBalance).toBe(100);
      expect(result.stakedBalances[0].olasDepositBalance).toBe(200);
      expect(consoleSpy).toHaveBeenCalledWith('Invalid service state');

      consoleSpy.mockRestore();
    });
  });

  describe('staked balances — edge cases', () => {
    it('skips services with null/invalid serviceNftTokenId', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      const serviceNoToken = makeMiddlewareService({ token: null });
      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [serviceNoToken],
        masterWallets: [eoa, safe],
      });

      expect(result.stakedBalances).toHaveLength(0);
      expect(mockGetServiceRegistryInfo).not.toHaveBeenCalled();
    });

    it('skips services with token = 0 (invalid service id)', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      const serviceZeroToken = makeMiddlewareService({ token: 0 });
      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [serviceZeroToken],
        masterWallets: [eoa, safe],
      });

      expect(result.stakedBalances).toHaveLength(0);
      expect(mockGetServiceRegistryInfo).not.toHaveBeenCalled();
    });

    it('skips services with token = -1 (invalid service id)', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      const serviceMinusOne = makeMiddlewareService({ token: -1 });
      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [serviceMinusOne],
        masterWallets: [eoa, safe],
      });

      expect(result.stakedBalances).toHaveLength(0);
      expect(mockGetServiceRegistryInfo).not.toHaveBeenCalled();
    });

    it('skips services when no matching masterSafe exists for the chain', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      // Service is on Gnosis, but Safe is on Base
      const service = makeMiddlewareService();
      const eoa = makeMasterEoa();
      const baseSafe = makeMasterSafe(EvmChainIdMap.Base, SECOND_SAFE_ADDRESS);

      const result = await readBalances({
        services: [service],
        masterWallets: [eoa, baseSafe],
      });

      expect(result.stakedBalances).toHaveLength(0);
      expect(mockGetServiceRegistryInfo).not.toHaveBeenCalled();
    });

    it('handles multiple services across chains', async () => {
      mockProviders = [
        [
          String(EvmChainIdMap.Gnosis),
          { provider: mockProvider, multicallProvider: mockMulticallProvider },
        ],
        [
          String(EvmChainIdMap.Base),
          { provider: mockProvider, multicallProvider: mockMulticallProvider },
        ],
      ] as unknown as ProviderEntry[];

      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      const SECOND_CONFIG_ID = MOCK_SERVICE_CONFIG_ID_3;

      mockGetServiceRegistryInfo
        .mockResolvedValueOnce({
          bondValue: 10,
          depositValue: 20,
          serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed,
        })
        .mockResolvedValueOnce({
          bondValue: 30,
          depositValue: 40,
          serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.FinishedRegistration,
        });

      const gnosisService = makeMiddlewareService({
        service_config_id: DEFAULT_SERVICE_CONFIG_ID,
        middlewareChain: MiddlewareChainMap.GNOSIS,
      });
      const baseService = makeMiddlewareService({
        service_config_id: SECOND_CONFIG_ID,
        middlewareChain: MiddlewareChainMap.BASE,
      });

      const eoa = makeMasterEoa();
      const gnosisSafe = makeMasterSafe(EvmChainIdMap.Gnosis);
      const baseSafe = makeMasterSafe(EvmChainIdMap.Base, SECOND_SAFE_ADDRESS);

      const result = await readBalances({
        services: [gnosisService, baseService],
        masterWallets: [eoa, gnosisSafe, baseSafe],
      });

      expect(result.stakedBalances).toHaveLength(2);

      const gnosisStaked = result.stakedBalances.find(
        (s) => s.serviceConfigId === DEFAULT_SERVICE_CONFIG_ID,
      );
      const baseStaked = result.stakedBalances.find(
        (s) => s.serviceConfigId === SECOND_CONFIG_ID,
      );

      expect(gnosisStaked).toBeDefined();
      expect(gnosisStaked!.olasBondBalance).toBe(10);
      expect(gnosisStaked!.olasDepositBalance).toBe(20);

      expect(baseStaked).toBeDefined();
      expect(baseStaked!.olasBondBalance).toBe(30);
      expect(baseStaked!.olasDepositBalance).toBe(40);
    });

    it('logs error for rejected individual service promises', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      mockGetServiceRegistryInfo.mockRejectedValue(new Error('Network error'));

      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await readBalances({
        services: [makeMiddlewareService()],
        masterWallets: [eoa, safe],
      });

      expect(consoleSpy).toHaveBeenCalledWith(
        'Error fetching registry details for',
        DEFAULT_SERVICE_CONFIG_ID,
        expect.any(Error),
      );
      expect(result.stakedBalances).toHaveLength(0);

      consoleSpy.mockRestore();
    });

    it('includes multisig address from chain_configs in staked balance result', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      mockGetServiceRegistryInfo.mockResolvedValue({
        bondValue: 5,
        depositValue: 10,
        serviceState: SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed,
      });

      const service = makeMiddlewareService({
        multisig: MOCK_MULTISIG_ADDRESS,
      });
      const eoa = makeMasterEoa();
      const safe = makeMasterSafe(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [service],
        masterWallets: [eoa, safe],
      });

      expect(result.stakedBalances[0].walletAddress).toBe(
        MOCK_MULTISIG_ADDRESS,
      );
    });
  });

  describe('invalid wallet address in native balance', () => {
    it('skips wallets with invalid addresses for native balance fetch', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from('1000000000000000000'));
      mockMulticallAll.mockImplementation(readZeroes);

      // Create a wallet with an invalid (non-checksummed, invalid) address
      const invalidWallet = {
        address: 'not-a-valid-address' as `0x${string}`,
        type: WALLET_TYPE.EOA,
        owner: WALLET_OWNER.Master,
      };

      const { balances: result } = await readWalletBalances([invalidWallet]);

      // The invalid address wallet should be skipped for native balance
      const nativeResults = result.filter((r) => r.isNative);
      expect(nativeResults).toHaveLength(0);
    });
  });

  describe('empty inputs', () => {
    it('returns empty arrays when services is empty', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);
      mockGetBalance.mockResolvedValue(BigNumber.from(0));
      mockMulticallAll.mockImplementation(readZeroes);

      const eoa = makeMasterEoa();

      const result = await readBalances({
        services: [],
        masterWallets: [eoa],
      });

      expect(result.stakedBalances).toEqual([]);
    });

    it('returns empty walletBalances when no masterWallets and no serviceWallets', async () => {
      setupSingleChainProvider(EvmChainIdMap.Gnosis);

      const result = await readBalances({
        services: [],
        masterWallets: [],
      });

      expect(result.walletBalances).toEqual([]);
      expect(result.stakedBalances).toEqual([]);
    });
  });
});

describe('getCrossChainBalances, chain by chain', () => {
  it('hands over a chain while another one still hangs', async () => {
    const makeEntry = (chainId: number, getBalance: jest.Mock) => [
      String(chainId),
      {
        provider: { getBalance },
        multicallProvider: { all: jest.fn(readZeroes) },
      },
    ];
    mockProviders = [
      makeEntry(
        EvmChainIdMap.Gnosis,
        jest.fn().mockReturnValue(new Promise(() => {})),
      ),
      makeEntry(
        EvmChainIdMap.Base,
        jest.fn().mockResolvedValue(BigNumber.from(0)),
      ),
    ] as unknown as ProviderEntry[];

    const onChainSettled = jest.fn();
    getCrossChainBalances({
      services: [],
      masterWallets: [makeMasterEoa()],
      onChainSettled,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onChainSettled).toHaveBeenCalledTimes(1);
    expect(onChainSettled).toHaveBeenCalledWith(
      EvmChainIdMap.Base,
      expect.objectContaining({ stakedBalances: [] }),
    );
  });
});

describe('mergeChainRead', () => {
  const { Gnosis, Base } = EvmChainIdMap;
  const makeBalances = (balance: number): ChainBalances => ({
    walletBalances: [{ balance } as WalletBalance],
    stakedBalances: [],
  });
  const makeRead = (readNumber: number) => ({
    wallets: [DEFAULT_SAFE_ADDRESS],
    readAt: readNumber * 1000,
    readNumber,
  });
  const first = mergeChainRead({}, Gnosis, makeBalances(1), makeRead(1));

  it('takes over a good read, with lowercase wallets', () => {
    expect(first[Gnosis]).toEqual({
      ...makeBalances(1),
      readAt: 1000,
      readNumber: 1,
      hasFailedSince: false,
      wallets: [DEFAULT_SAFE_ADDRESS.toLowerCase()],
    });
    const second = mergeChainRead(first, Base, makeBalances(2), makeRead(1));
    expect(second[Gnosis]).toBe(first[Gnosis]);
  });

  it('keeps the last read when a later one fails, and adds nothing without one', () => {
    expect(mergeChainRead(first, Gnosis, null, makeRead(2))[Gnosis]).toEqual({
      ...first[Gnosis],
      hasFailedSince: true,
    });
    expect(mergeChainRead(first, Base, null, makeRead(2))).toBe(first);
  });

  it.each([makeBalances(9), null])(
    'ignores a read that a newer one overtook',
    (balances) => {
      const newer = mergeChainRead(first, Gnosis, makeBalances(3), makeRead(3));
      expect(mergeChainRead(newer, Gnosis, balances, makeRead(2))).toBe(newer);
    },
  );
});
