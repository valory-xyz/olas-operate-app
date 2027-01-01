import { Flex, Typography } from 'antd';
import { kebabCase } from 'lodash';
import Image from 'next/image';
import styled from 'styled-components';

import { BackButton, CardFlex } from '@/components/ui';
import { CHAIN_CONFIG } from '@/config/chains';
import { TokenSymbolConfigMap } from '@/config/tokens';
import { COLOR } from '@/constants';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { formatTokenAmount } from '@/utils';

import { PearlWalletToExternalWallet } from '../../components/PearlWalletToExternalWallet';

const { Title, Text } = Typography;

const OverviewContainer = styled(Flex)`
  padding: 12px 16px;
  border-radius: 10px;
  background-color: ${COLOR.BACKGROUND};
`;

const WithdrawalAddressTitle = () => (
  <Flex vertical justify="space-between" gap={12}>
    <Title level={3} className="m-0">
      Enter Withdrawal Address
    </Title>
  </Flex>
);

export const ChainAndAmountOverview = ({ onBack }: { onBack: () => void }) => {
  const { walletChainId, reviewedTransfers } = usePearlWallet();
  const chainDetails = walletChainId ? CHAIN_CONFIG[walletChainId] : null;

  return (
    <CardFlex $noBorder $padding="32px" className="w-full">
      <Flex gap={32} vertical>
        <Flex gap={12} vertical>
          <BackButton onPrev={onBack} />
          <WithdrawalAddressTitle />
        </Flex>
        <PearlWalletToExternalWallet />

        <Flex vertical gap={32}>
          {chainDetails?.name && (
            <Flex vertical gap={8}>
              <Text className="text-neutral-tertiary">Destination chain</Text>
              <OverviewContainer gap={8} align="center">
                <Image
                  src={`/chains/${kebabCase(chainDetails.name)}-chain.png`}
                  alt={`${chainDetails.name} logo`}
                  width={20}
                  height={20}
                />
                {chainDetails.name}
              </OverviewContainer>
            </Flex>
          )}

          <Flex vertical gap={8}>
            <Text className="text-neutral-tertiary">You will receive</Text>
            <OverviewContainer vertical gap={12}>
              {reviewedTransfers.map(({ symbol, amount }) => (
                <Flex key={symbol} gap={8} align="center">
                  <Image
                    src={TokenSymbolConfigMap[symbol].image}
                    alt={`${symbol} logo`}
                    width={20}
                    height={20}
                  />
                  <Text>
                    {formatTokenAmount(amount)} {symbol}
                  </Text>
                </Flex>
              ))}
            </OverviewContainer>
          </Flex>
        </Flex>
      </Flex>
    </CardFlex>
  );
};
