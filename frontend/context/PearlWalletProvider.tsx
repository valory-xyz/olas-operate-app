import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { ACTIVE_AGENTS } from '@/config/agents';
import { CHAIN_CONFIG } from '@/config/chains';
import { TokenSymbol } from '@/config/tokens';
import { EvmChainId, type EvmChainName, MasterSafe, PAGES } from '@/constants';
import {
  BalanceStatus,
  useArchivedAgents,
  useAvailableAssets,
  useBalanceAndRefillRequirementsContext,
  useBalanceContext,
  useFundingEligibleServices,
  useMasterWalletContext,
  usePageState,
  usePearlWalletBalanceStatus,
  useService,
  useServices,
} from '@/hooks';
import {
  Address,
  AvailableAsset,
  MiddlewareServiceResponse,
  Nullable,
  Optional,
  StakedAsset,
  TokenAmountDetails,
  TokenAmounts,
  TokenBalanceRecord,
  ValueOf,
} from '@/types';
import {
  generateAgentName,
  isValidServiceId,
  matchesAgentConfig,
} from '@/utils';
import { asEvmChainId, asMiddlewareChain } from '@/utils/middlewareHelpers';
import { sortServicesAsSidebar } from '@/utils/serviceOrder';

import {
  ReviewedTransfer,
  STEPS,
  WalletChain,
} from '../components/PearlWallet/types';
import {
  getInitialDepositForMasterSafe,
  getReviewedTransfers,
} from '../components/PearlWallet/utils';

const getMasterSafeAddress = (
  chainId: EvmChainId,
  masterSafes?: MasterSafe[],
) => masterSafes?.find((safe) => safe.evmChainId === chainId)?.address ?? null;

/**
 * Get the unique list of chains from the middleware services, in sidebar order.
 */
const getChainList = (
  services: MiddlewareServiceResponse[] | undefined,
  archivedInstances: string[],
) => {
  if (!services) return [];
  const chainMap = new Map<
    EvmChainId,
    { chainId: EvmChainId; chainName: EvmChainName }
  >();

  sortServicesAsSidebar(services, archivedInstances).forEach((service) => {
    const agent = ACTIVE_AGENTS.find(([, agentConfig]) =>
      matchesAgentConfig(service, agentConfig),
    );
    if (!agent) return;

    // The instance's own chain, not the agent config's. A multi-chain agent
    // (Connect) keeps one static `evmHomeChainId` for back-compat while each
    // instance runs on its own chain, so reading the config here offered
    // Gnosis for a Robinhood instance — and the chain select, whose value
    // comes from the resolved config, then had no option to render and fell
    // back to showing the raw chain id.
    if (!service.home_chain) return;
    const chainId = asEvmChainId(service.home_chain);
    if (!CHAIN_CONFIG[chainId]) return;

    if (!chainMap.has(chainId)) {
      const chainName = CHAIN_CONFIG[chainId].name as EvmChainName;
      chainMap.set(chainId, { chainId, chainName });
    }
  });

  return Array.from(chainMap.values());
};

const PearlWalletContext = createContext<{
  walletStep: ValueOf<typeof STEPS>;
  updateStep: (newStep: ValueOf<typeof STEPS>) => void;
  gotoPearlWallet: () => void;
  isLoading: boolean;
  chains: WalletChain[];
  masterSafeAddress: Nullable<Address>;
  walletChainId: Nullable<EvmChainId>;
  onWalletChainChange: (
    chainId: EvmChainId,
    options?: { canNavigateOnReset?: boolean },
  ) => void;
  /** Whether the balances on the selected chain are current */
  balanceStatus: BalanceStatus;
  availableAssets: AvailableAsset[];
  stakedAssets: StakedAsset[];
  amountsToWithdraw: TokenAmounts;
  onAmountChange: (symbol: TokenSymbol, details: TokenAmountDetails) => void;
  /** The withdrawal as the user reviews it, no longer tied to the balances. */
  reviewedTransfers: ReviewedTransfer[];
  reviewWithdrawal: () => void;
  amountsToDeposit: TokenAmounts;
  onDepositAmountChange: (
    symbol: TokenSymbol,
    details: TokenAmountDetails,
  ) => void;
  updateAmountsToDeposit: (amounts: TokenAmounts) => void;
  initializeDepositAmounts: () => void;
  onReset: (canNavigateOnReset?: boolean) => void;
  /** Initial values for funding agent wallet based on refill requirements */
  defaultRequirementDepositValues: Optional<TokenBalanceRecord>;
}>({
  walletStep: STEPS.PEARL_WALLET_SCREEN,
  updateStep: () => {},
  gotoPearlWallet: () => {},
  isLoading: false,
  walletChainId: null,
  masterSafeAddress: null,
  onWalletChainChange: () => {},
  chains: [],
  balanceStatus: {
    status: 'never_read',
    readAt: null,
    chainName: '',
    isLoading: false,
  },
  stakedAssets: [],
  availableAssets: [],
  amountsToWithdraw: {},
  onAmountChange: () => {},
  reviewedTransfers: [],
  reviewWithdrawal: () => {},
  amountsToDeposit: {},
  onDepositAmountChange: () => {},
  updateAmountsToDeposit: () => {},
  initializeDepositAmounts: () => {},
  onReset: () => {},
  defaultRequirementDepositValues: {},
});

export const PearlWalletProvider = ({ children }: { children: ReactNode }) => {
  const {
    isLoading: isServicesLoading,
    selectedAgentConfig,
    selectedService,
    services,
    availableServiceConfigIds,
  } = useServices();
  const { getFundingEligibleServiceConfigIdsOf } = useFundingEligibleServices();
  const { isLoaded, getServiceSafeOf, getAgentTypeOf } = useService(
    selectedService?.service_config_id,
  );
  const { isLoading: isBalanceLoading, getStakedOlasBalanceOf } =
    useBalanceContext();
  const { getRefillRequirementsOf } = useBalanceAndRefillRequirementsContext();
  const { masterSafes } = useMasterWalletContext();
  const { archivedInstances } = useArchivedAgents();
  const { pageState, goto } = usePageState();

  const [walletStep, setWalletStep] = useState<ValueOf<typeof STEPS>>(
    STEPS.PEARL_WALLET_SCREEN,
  );

  const [walletChainId, setWalletChainId] = useState<EvmChainId>(
    selectedAgentConfig.evmHomeChainId,
  );
  const [amountsToWithdraw, setAmountsToWithdraw] = useState<TokenAmounts>({});
  const [reviewedTransfers, setReviewedTransfers] = useState<
    ReviewedTransfer[]
  >([]);
  const [amountsToDeposit, setAmountsToDeposit] = useState<TokenAmounts>({});
  const [defaultRequirementDepositValues, setDefaultDepositValues] =
    useState<TokenBalanceRecord>({});

  const getServiceTokenId = useCallback(
    (chainId: EvmChainId, configId: string) => {
      const chainName = asMiddlewareChain(chainId);
      const service = services?.find(
        (entry) =>
          entry.service_config_id === configId &&
          entry.home_chain === chainName,
      );

      const tokenId = service?.chain_configs?.[chainName]?.chain_data?.token;
      return tokenId;
    },
    [services],
  );

  // Keep wallet chain stable while user is actively on Pearl Wallet screens.
  // Auto-run can rotate selected agents in the background; that should not
  // force-switch the segmented chain tab while the user is viewing wallets.
  useEffect(() => {
    if (
      pageState === PAGES.PearlWallet ||
      pageState === PAGES.FundPearlWallet
    ) {
      return;
    }
    setWalletChainId(selectedAgentConfig.evmHomeChainId);
  }, [pageState, selectedAgentConfig.evmHomeChainId]);

  const { isLoading: isAvailableAssetsLoading, availableAssets } =
    useAvailableAssets(walletChainId, {
      // For deposit, we only want to show assets in the safe.
      includeMasterEoa:
        walletStep !== STEPS.DEPOSIT ||
        pageState !== PAGES.DepositOlasForStaking,
    });
  const balanceStatus = usePearlWalletBalanceStatus(walletChainId);
  const masterSafeAddress = useMemo(
    () => getMasterSafeAddress(walletChainId, masterSafes),
    [masterSafes, walletChainId],
  );

  // Function to manually initialize deposit amounts based on refill requirements
  const initializeDepositAmounts = useCallback(() => {
    if (!masterSafeAddress) return;

    const defaultRequirementDepositValues = getInitialDepositForMasterSafe(
      walletChainId,
      masterSafeAddress,
      getFundingEligibleServiceConfigIdsOf(walletChainId),
      getRefillRequirementsOf,
    );

    if (!defaultRequirementDepositValues) return;

    setDefaultDepositValues(defaultRequirementDepositValues);
    setAmountsToDeposit(defaultRequirementDepositValues);
  }, [
    walletChainId,
    masterSafeAddress,
    getFundingEligibleServiceConfigIdsOf,
    getRefillRequirementsOf,
  ]);

  // list of unique chains where the user has services
  const chains = useMemo(
    () => getChainList(services, archivedInstances),
    [services, archivedInstances],
  );

  // staked OLAS
  const stakedAssets: StakedAsset[] = useMemo(() => {
    const configIds = availableServiceConfigIds.filter(
      ({ chainId }) => chainId === walletChainId,
    );

    return configIds.map(({ configId, chainId }) => {
      const agentSafe = getServiceSafeOf?.(walletChainId, configId)?.address;
      const tokenId = getServiceTokenId(chainId, configId);
      const agentName = isValidServiceId(tokenId)
        ? generateAgentName(chainId, tokenId)
        : `My ${selectedAgentConfig.displayName}`;
      const agentType = getAgentTypeOf(walletChainId, configId);

      return {
        chainId,
        configId,
        agentName,
        agentImgSrc: agentType ? `/agent-${agentType}-icon.png` : null,
        symbol: 'OLAS',
        amount: getStakedOlasBalanceOf(agentSafe!) ?? 0,
      };
    });
  }, [
    availableServiceConfigIds,
    walletChainId,
    getServiceSafeOf,
    getAgentTypeOf,
    getServiceTokenId,
    getStakedOlasBalanceOf,
    selectedAgentConfig.displayName,
  ]);

  const updateStep = useCallback(
    (newStep: ValueOf<typeof STEPS>) => {
      setWalletStep(newStep);
    },
    [setWalletStep],
  );

  const onAmountChange = useCallback(
    (symbol: TokenSymbol, details: TokenAmountDetails) => {
      setAmountsToWithdraw((prev) => ({ ...prev, [symbol]: details }));
    },
    [],
  );

  const reviewWithdrawal = useCallback(() => {
    setReviewedTransfers(
      getReviewedTransfers(amountsToWithdraw, availableAssets, walletChainId),
    );
  }, [amountsToWithdraw, availableAssets, walletChainId]);

  const onDepositAmountChange = useCallback(
    (symbol: TokenSymbol, details: TokenAmountDetails) => {
      setAmountsToDeposit((prev) => ({ ...prev, [symbol]: details }));
    },
    [],
  );

  const updateAmountsToDeposit = useCallback(
    (amounts: TokenAmounts) => {
      setAmountsToDeposit(amounts);
    },
    [setAmountsToDeposit],
  );

  const onReset = useCallback((canNavigateOnReset?: boolean) => {
    setAmountsToWithdraw({});
    setReviewedTransfers([]);
    setAmountsToDeposit({});
    setDefaultDepositValues({});

    if (canNavigateOnReset) {
      setWalletStep(STEPS.PEARL_WALLET_SCREEN);
    }
  }, []);

  const onWalletChainChange = useCallback(
    (chainId: EvmChainId, options?: { canNavigateOnReset?: boolean }) => {
      onReset(options?.canNavigateOnReset);
      setWalletChainId(chainId);
    },
    [onReset],
  );

  const gotoPearlWallet = useCallback(() => {
    goto(PAGES.PearlWallet);
    updateStep(STEPS.PEARL_WALLET_SCREEN);
  }, [updateStep, goto]);

  const isLoading =
    isServicesLoading ||
    !isLoaded ||
    isBalanceLoading ||
    isAvailableAssetsLoading;

  return (
    <PearlWalletContext.Provider
      value={{
        walletStep,
        updateStep,
        gotoPearlWallet,

        isLoading,
        balanceStatus,
        availableAssets,
        stakedAssets,
        masterSafeAddress,

        // for chain
        walletChainId,
        onWalletChainChange,
        chains,

        // for withdraw
        amountsToWithdraw,
        onAmountChange,
        reviewedTransfers,
        reviewWithdrawal,

        // for deposit
        amountsToDeposit,
        onDepositAmountChange,
        updateAmountsToDeposit,
        initializeDepositAmounts,
        onReset,

        // Initial values for funding agent wallet
        defaultRequirementDepositValues,
      }}
    >
      {children}
    </PearlWalletContext.Provider>
  );
};

export const usePearlWallet = () => {
  const context = useContext(PearlWalletContext);
  if (!context) {
    throw new Error('usePearlWallet must be used within a PearlWalletProvider');
  }
  return context;
};
