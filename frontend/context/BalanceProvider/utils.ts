import { getAddress, isAddress } from 'ethers/lib/utils';
import { Contract as MulticallContract } from 'ethers-multicall';
import { isNil, toLower } from 'lodash';

import { ERC20_BALANCE_OF_STRING_FRAGMENT } from '@/abis/erc20';
import { providers } from '@/config/providers';
import { TOKEN_CONFIG, TokenType } from '@/config/tokens';
import { EvmChainId, type MiddlewareChain } from '@/constants';
import {
  AgentWallet,
  MasterSafe,
  MasterWallet,
  SERVICE_REGISTRY_L2_SERVICE_STATE,
  ServiceRegistryL2ServiceState,
  WALLET_TYPE,
} from '@/constants';
import { StakedAgentService } from '@/service/agents/shared-services/StakedAgentService';
import { MiddlewareServiceResponse } from '@/types';
import {
  ChainBalances,
  ChainRead,
  ChainReads,
  CrossChainStakedBalances,
  WalletBalance,
} from '@/types/Balance';
import { asEvmChainId, asMiddlewareChain } from '@/utils/middlewareHelpers';
import { formatUnits } from '@/utils/numberFormatters';
import { isValidServiceId } from '@/utils/service';

/**
 * Corrects the bond and deposit balances based on the service state
 * @note the service state is used to determine the correct bond and deposit balances
 */
const correctBondDepositByServiceState = ({
  olasBondBalance,
  olasDepositBalance,
  serviceState,
}: {
  olasBondBalance: number;
  olasDepositBalance: number;
  serviceState: ServiceRegistryL2ServiceState;
}) => {
  switch (serviceState) {
    case SERVICE_REGISTRY_L2_SERVICE_STATE.NonExistent:
    case SERVICE_REGISTRY_L2_SERVICE_STATE.PreRegistration:
      return { olasBondBalance: 0, olasDepositBalance: 0 };
    case SERVICE_REGISTRY_L2_SERVICE_STATE.ActiveRegistration:
      return { olasBondBalance: 0, olasDepositBalance };
    case SERVICE_REGISTRY_L2_SERVICE_STATE.FinishedRegistration:
    case SERVICE_REGISTRY_L2_SERVICE_STATE.Deployed:
      return { olasBondBalance, olasDepositBalance };
    case SERVICE_REGISTRY_L2_SERVICE_STATE.TerminatedBonded:
      return { olasBondBalance, olasDepositBalance: 0 };
    default:
      console.error('Invalid service state');
      return { olasBondBalance, olasDepositBalance };
  }
};

const getChainWalletBalances = async (
  [evmChainIdKey, { multicallProvider, provider }]: (typeof providers)[number],
  wallets: (MasterWallet | AgentWallet)[],
): Promise<WalletBalance[]> => {
  const evmChainId = +evmChainIdKey as EvmChainId;
  const chainWallets = wallets.filter(
    (wallet) =>
      isAddress(wallet.address) &&
      (wallet.type === WALLET_TYPE.EOA ||
        (wallet.type === WALLET_TYPE.Safe && wallet.evmChainId === evmChainId)),
  );

  const balances: WalletBalance[] = [];
  for (const { tokenType, symbol, address, decimals } of Object.values(
    TOKEN_CONFIG[evmChainId],
  )) {
    if (tokenType === TokenType.NativeGas) {
      const nativeBalances = await Promise.all(
        chainWallets.map((wallet) =>
          provider.getBalance(getAddress(wallet.address)),
        ),
      );
      nativeBalances.forEach((balance, index) => {
        balances.push({
          walletAddress: chainWallets[index].address,
          evmChainId,
          symbol,
          isNative: true,
          balance: Number(formatUnits(balance)),
          balanceString: formatUnits(balance),
        });
      });
      continue;
    }

    const isWrappedToken = tokenType === TokenType.Wrapped;
    if (!address || !(tokenType === TokenType.Erc20 || isWrappedToken)) {
      continue;
    }

    const erc20Contract = new MulticallContract(
      address,
      ERC20_BALANCE_OF_STRING_FRAGMENT,
    );
    const erc20Balances = await multicallProvider.all(
      chainWallets.map((wallet) => erc20Contract.balanceOf(wallet.address)),
    );
    chainWallets.forEach((wallet, index) => {
      balances.push({
        walletAddress: wallet.address,
        evmChainId,
        symbol,
        isNative: false,
        isWrappedToken,
        /** @deprecated Use balanceString instead */
        balance: Number(formatUnits(erc20Balances[index], decimals)),
        balanceString: formatUnits(erc20Balances[index], decimals),
      });
    });
  }

  return balances;
};

/** Bond and deposit of the given services, which all live on one chain. */
const getStakedBalances = async (
  services: MiddlewareServiceResponse[],
  masterSafeAddresses: MasterSafe[],
): Promise<CrossChainStakedBalances> => {
  const balances: CrossChainStakedBalances = [];

  const registryInfoPromises = services.map(async (service) => {
    const serviceConfigId = service.service_config_id;
    const middlewareChain: MiddlewareChain = service.home_chain;
    const chainConfig = service.chain_configs[middlewareChain];
    const { token: serviceNftTokenId } = chainConfig.chain_data;
    const masterSafeAddress = masterSafeAddresses.find(
      (masterSafe) => masterSafe.evmChainId === asEvmChainId(middlewareChain),
    )?.address;

    if (
      isNil(serviceNftTokenId) ||
      !isValidServiceId(serviceNftTokenId) ||
      isNil(masterSafeAddress) ||
      !isAddress(masterSafeAddress)
    ) {
      return null;
    }

    const registryInfo = await StakedAgentService.getServiceRegistryInfo(
      masterSafeAddress,
      serviceNftTokenId,
      asEvmChainId(middlewareChain),
    );

    return {
      serviceConfigId,
      chainId: middlewareChain,
      ...registryInfo,
    };
  });

  const registryInfos = await Promise.allSettled(registryInfoPromises);
  registryInfos.forEach((res, idx) => {
    if (res.status !== 'fulfilled') {
      const id = services[idx].service_config_id;
      console.error('Error fetching registry details for', id, res.reason);
      return;
    }

    const value = res.value;
    if (!value) return;

    const { serviceConfigId, chainId, depositValue, bondValue, serviceState } =
      value;
    balances.push({
      serviceConfigId,
      evmChainId: asEvmChainId(chainId),
      ...correctBondDepositByServiceState({
        olasBondBalance: bondValue,
        olasDepositBalance: depositValue,
        serviceState,
      }),
      walletAddress: services[idx].chain_configs[chainId].chain_data.multisig!, // Multisig must exist if registry info is fetched
    });
  });

  const failedRead = registryInfos.find(({ status }) => status === 'rejected');
  if (failedRead) throw (failedRead as PromiseRejectedResult).reason;

  return balances;
};

/** Reads every chain on its own; one missing balance fails its whole chain. */
export const getCrossChainBalances = async ({
  services,
  masterWallets,
  serviceWallets,
  onChainSettled,
}: {
  services: MiddlewareServiceResponse[];
  masterWallets: MasterWallet[];
  serviceWallets?: AgentWallet[];
  /** Called as soon as a chain is done, with `null` when its read failed */
  onChainSettled: (chainId: EvmChainId, balances: ChainBalances | null) => void;
}): Promise<void> => {
  const wallets = [...masterWallets, ...(serviceWallets ?? [])];
  const masterSafes = masterWallets.filter(
    (masterWallet): masterWallet is MasterSafe =>
      masterWallet.type === WALLET_TYPE.Safe,
  );

  const readChain = async (entry: (typeof providers)[number]) => {
    const chainId = +entry[0] as EvmChainId;
    try {
      const [walletBalances, stakedBalances] = await Promise.all([
        getChainWalletBalances(entry, wallets),
        getStakedBalances(
          services.filter(
            ({ home_chain }) => home_chain === asMiddlewareChain(chainId),
          ),
          masterSafes,
        ),
      ]);
      return { chainId, balances: { walletBalances, stakedBalances } };
    } catch (error) {
      console.error('Error fetching balances for chain:', chainId, error);
      return { chainId, balances: null };
    }
  };

  await Promise.all(
    providers.map(async (entry) => {
      const { chainId, balances } = await readChain(entry);
      onChainSettled(chainId, balances);
    }),
  );
};

/** A failed read keeps the last complete one; an overtaken read changes nothing. */
export const mergeChainRead = (
  previous: ChainReads,
  chainId: EvmChainId,
  balances: ChainBalances | null,
  read: Pick<ChainRead, 'wallets' | 'readAt' | 'readNumber'>,
): ChainReads => {
  const lastRead = previous[chainId];
  if (lastRead && lastRead.readNumber > read.readNumber) return previous;
  if (balances) {
    return {
      ...previous,
      [chainId]: {
        ...balances,
        ...read,
        wallets: read.wallets.map(toLower),
        hasFailedSince: false,
      },
    };
  }
  if (!lastRead) return previous;
  return { ...previous, [chainId]: { ...lastRead, hasFailedSince: true } };
};
