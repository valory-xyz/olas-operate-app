import { Flex, Typography } from 'antd';
import { compact, isEmpty, partition } from 'lodash';

import { Alert } from '@/components/ui';
import { UNICODE_SYMBOLS } from '@/constants';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import {
  useBalanceAndRefillRequirementsContext,
  useBalanceContext,
  useFundingEligibleServices,
  useMasterWalletContext,
} from '@/hooks';
import { tokenBalancesToSentence } from '@/utils';

import { WalletChain } from '../../types';
import { getInitialDepositForMasterSafe } from '../../utils';

const { Text } = Typography;

export const LowPearlWalletBalanceAlert = () => {
  const { chains } = usePearlWallet();
  const { isPearlWalletRefillRequired, getRefillRequirementsOf } =
    useBalanceAndRefillRequirementsContext();
  const { getChainBalanceState } = useBalanceContext();
  const { getMasterSafeOf } = useMasterWalletContext();
  const { getFundingEligibleServiceConfigIdsOf } = useFundingEligibleServices();

  if (!isPearlWalletRefillRequired) return null;

  // No claim about a balance Pearl couldn't read.
  const [unreadChains, readChains] = partition(
    chains,
    ({ chainId }) =>
      getChainBalanceState(chainId, getMasterSafeOf?.(chainId)?.address)
        .status === 'never_read',
  );
  const fundsRequiredByChain = compact(
    readChains.map(({ chainId, chainName }: WalletChain) => {
      const masterSafe = getMasterSafeOf?.(chainId)?.address;
      if (!masterSafe) return null;

      const fundsRequired = getInitialDepositForMasterSafe(
        chainId,
        masterSafe,
        getFundingEligibleServiceConfigIdsOf(chainId),
        getRefillRequirementsOf,
      );
      if (!fundsRequired || isEmpty(fundsRequired)) return null;
      return { chainId, chainName, fundsRequired };
    }),
  );

  if (unreadChains.length > 0 && fundsRequiredByChain.length === 0) return null;

  return (
    <Alert
      wide
      type="error"
      showIcon
      message={
        <Flex vertical gap={4}>
          <Text className="text-sm font-weight-500">
            Low Pearl Wallet Balance
          </Text>
          <Text className="text-sm">
            To continue using Pearl without interruption, deposit the amounts
            below into your Pearl Wallet.
          </Text>
          <Flex vertical gap={2} className="ml-8">
            {fundsRequiredByChain.map(
              ({ chainId, chainName, fundsRequired }) => (
                <Flex key={chainId} gap={6}>
                  <Text className="text-sm">{UNICODE_SYMBOLS.BULLET}</Text>
                  <Text className="text-sm">
                    {tokenBalancesToSentence(fundsRequired)}
                  </Text>
                  <Text className="text-sm">
                    {UNICODE_SYMBOLS.SMALL_BULLET}
                  </Text>
                  <Text className="text-sm">{chainName}</Text>
                </Flex>
              ),
            )}
          </Flex>
        </Flex>
      }
      className="mt-16"
    />
  );
};
