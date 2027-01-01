import { getAddress, isAddress } from 'ethers/lib/utils';
import { Contract as MulticallContract } from 'ethers-multicall';
import { difference, isNil, mapValues, toLower } from 'lodash';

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
  ChainReads,
  CrossChainBalances,
  CrossChainStakedBalances,
  WalletBalance,
} from '@/types/Balance';
import { asEvmChainId } from '@/utils/middlewareHelpers';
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

/**
 * Reads every chain on its own. A chain counts as read only when all its
 * balances were: with one missing, none of its balances are returned.
 */
export const getCrossChainWalletBalances = async (
  wallets: (MasterWallet | AgentWallet)[],
): Promise<{ balances: WalletBalance[]; readChains: EvmChainId[] }> => {
  const results = await Promise.allSettled(
    providers.map((entry) => getChainWalletBalances(entry, wallets)),
  );

  const balances: WalletBalance[] = [];
  const readChains: EvmChainId[] = [];
  results.forEach((result, index) => {
    const [evmChainIdKey] = providers[index];
    if (result.status === 'rejected') {
      console.error(
        'Error fetching balances for chain:',
        evmChainIdKey,
        result.reason,
      );
      return;
    }
    balances.push(...result.value);
    readChains.push(+evmChainIdKey as EvmChainId);
  });

  return { balances, readChains };
};

/**
 * Get the staked balances for all services.
 * ie, the bond and deposit balances for all services on all chains.
 */
const getCrossChainStakedBalances = async (
  services: MiddlewareServiceResponse[],
  masterSafeAddresses: MasterSafe[],
): Promise<{
  balances: CrossChainStakedBalances;
  failedChains: EvmChainId[];
}> => {
  const balances: CrossChainStakedBalances = [];
  const failedChains: EvmChainId[] = [];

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
      failedChains.push(asEvmChainId(services[idx].home_chain));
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

  return { balances, failedChains };
};

/**
 * Fetches wallet balances and staked balances, and says which chains were read
 * completely. Balances of any other chain are left out.
 */
export const getCrossChainBalances = async ({
  services,
  masterWallets,
  serviceWallets,
}: {
  services: MiddlewareServiceResponse[];
  masterWallets: MasterWallet[];
  serviceWallets?: AgentWallet[];
}): Promise<CrossChainBalances> => {
  const masterSafes = masterWallets.filter(
    (masterWallet): masterWallet is MasterSafe =>
      masterWallet.type === WALLET_TYPE.Safe,
  );

  const [wallet, staked] = await Promise.all([
    getCrossChainWalletBalances([...masterWallets, ...(serviceWallets ?? [])]),
    getCrossChainStakedBalances(services, masterSafes),
  ]);

  const readChains = difference(wallet.readChains, staked.failedChains);
  const isRead = ({ evmChainId }: { evmChainId: number }) =>
    readChains.includes(evmChainId as EvmChainId);

  return {
    readChains,
    walletBalances: wallet.balances.filter(isRead),
    stakedBalances: staked.balances.filter(isRead),
  };
};

/**
 * Takes over every chain that was read now. Any other chain keeps its last
 * complete read, marked as failed.
 */
export const mergeChainReads = (
  previous: ChainReads,
  { readChains, walletBalances, stakedBalances }: CrossChainBalances,
  { wallets, readAt }: { wallets: string[]; readAt: number },
): ChainReads => {
  const reads = mapValues(previous, (read) => ({
    ...read!,
    hasFailedSince: true,
  })) as ChainReads;
  readChains.forEach((chainId) => {
    reads[chainId] = {
      readAt,
      hasFailedSince: false,
      wallets: wallets.map(toLower),
      walletBalances: walletBalances.filter((b) => b.evmChainId === chainId),
      stakedBalances: stakedBalances.filter((b) => b.evmChainId === chainId),
    };
  });
  return reads;
};
