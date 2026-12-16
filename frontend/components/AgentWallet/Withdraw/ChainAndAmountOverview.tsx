import { ArrowRightOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { Button, Flex, Skeleton, Typography } from 'antd';
import { kebabCase } from 'lodash';
import Image from 'next/image';
import styled from 'styled-components';

import { AgentNft } from '@/components/AgentNft';
import {
  BackButton,
  CardFlex,
  Divider,
  Tooltip,
  TransferDirectionRow,
} from '@/components/ui';
import { CHAIN_CONFIG } from '@/config/chains';
import { TokenSymbolConfigMap } from '@/config/tokens';
import { COLOR } from '@/constants';
import { useBalanceContext, useServices } from '@/hooks';
import { formatNumber } from '@/utils';

import { useAgentWallet } from '../AgentWalletProvider';

const { Title, Text } = Typography;

const OverviewContainer = styled(Flex)`
  padding: 12px 16px;
  border-radius: 10px;
  background-color: ${COLOR.BACKGROUND};
`;

const InfoIcon = styled(InfoCircleOutlined)`
  font-size: 20px;
`;

// antd floors a small input skeleton at 120px; tripled class outranks that rule.
const OlasSkeleton = styled(Skeleton.Input)`
  &&& .ant-skeleton-input {
    width: 80px;
    min-width: 80px;
  }
`;

const AssetsFromStakingContractTitle = () => (
  <Flex align="center" gap={8}>
    <Text className="text-neutral-tertiary">Assets from staking contract</Text>
    <Tooltip
      title={
        <Text className="text-sm">
          Each AI agent has staked assets defined by its staking contract — an
          Agent NFT and an OLAS deposit. You can find these in your Pearl
          Wallet.
        </Text>
      }
      placement="right"
      style={{ fontSize: 14 }}
    >
      <InfoIcon className="text-neutral-tertiary" />
    </Tooltip>
  </Flex>
);

const WithdrawalAddressTitle = () => (
  <Flex vertical justify="space-between" gap={12}>
    <Title level={3} className="m-0">
      Decommission Agent
    </Title>
    <Text className="text-neutral-secondary">
      Your OLAS will be unstaked and the agent’s funds will return to your Pearl
      Wallet. To run the agent again, you’ll need to fund it. Review the assets
      that will be moved to your Pearl Wallet.
    </Text>
  </Flex>
);

const AgentWalletToPearlWallet = () => {
  const { agentName, agentImgSrc } = useAgentWallet();
  return (
    <Flex vertical style={{ margin: '0 -32px' }}>
      <Divider className="m-0" />
      <TransferDirectionRow
        gap={16}
        style={{ padding: '12px 32px' }}
        align="center"
      >
        <Flex gap={8} align="center">
          <Text type="secondary">From</Text>{' '}
          {agentImgSrc && (
            <Image src={agentImgSrc} alt={agentName} width={28} height={28} />
          )}
          <Text className="font-weight-500 text-neutral-secondary">
            {agentName}
          </Text>
        </Flex>
        <ArrowRightOutlined style={{ fontSize: 12 }} />
        <Text>
          <Text type="secondary">To</Text>{' '}
          <Text className="font-weight-500 text-neutral-secondary">
            Pearl Wallet
          </Text>
        </Text>
      </TransferDirectionRow>
      <Divider className="m-0" />
    </Flex>
  );
};

const DestinationChain = ({ chainName }: { chainName: string }) => (
  <Flex vertical gap={8}>
    <Text className="text-neutral-tertiary">Destination chain</Text>
    <OverviewContainer gap={8} align="center">
      <Image
        src={`/chains/${kebabCase(chainName)}-chain.png`}
        alt={`${chainName} logo`}
        width={20}
        height={20}
      />
      {chainName}
    </OverviewContainer>
  </Flex>
);

const AssetsFromAgentWallet = () => {
  const { availableAssets } = useAgentWallet();

  if (availableAssets.length === 0) return null;
  return (
    <Flex vertical gap={8}>
      <Text className="text-neutral-tertiary">Assets from Agent Wallet</Text>
      <OverviewContainer gap={12} vertical>
        {availableAssets.map((asset) => (
          <Flex key={asset.symbol} gap={8} align="center">
            <Image
              src={TokenSymbolConfigMap[asset.symbol].image}
              alt={asset.symbol}
              width={20}
              height={20}
            />
            <Text>
              {formatNumber(asset.amount, 4)} {asset.symbol}
            </Text>
          </Flex>
        ))}
      </OverviewContainer>
    </Flex>
  );
};

const AssetsFromStakingContract = () => {
  const { isLoading: isBalanceLoading, getStakedOlasBalanceByServiceConfigId } =
    useBalanceContext();
  const { selectedService } = useServices();
  const isReady = !isBalanceLoading && !!selectedService?.service_config_id;

  return (
    <Flex vertical gap={8}>
      <AssetsFromStakingContractTitle />
      <OverviewContainer vertical gap={12} align="start">
        <Flex gap={8} align="center">
          <Image
            src={`/tokens/olas-icon.png`}
            alt="OLAS rewards"
            width={20}
            height={20}
          />
          {isReady ? (
            <Text>
              {formatNumber(
                getStakedOlasBalanceByServiceConfigId(
                  selectedService.service_config_id,
                ),
                4,
              )}{' '}
              OLAS
            </Text>
          ) : (
            <OlasSkeleton active size="small" />
          )}
        </Flex>

        <AgentNft justify="flex-start" />
      </OverviewContainer>
    </Flex>
  );
};

type ChainAndAmountOverviewProps = {
  onBack: () => void;
  onWithdraw: () => void;
};

export const ChainAndAmountOverview = ({
  onBack,
  onWithdraw,
}: ChainAndAmountOverviewProps) => {
  const { walletChainId } = useAgentWallet();
  const chainDetails = walletChainId ? CHAIN_CONFIG[walletChainId] : null;

  return (
    <CardFlex $noBorder $padding="32px" className="w-full">
      <Flex gap={32} vertical>
        <Flex gap={12} vertical>
          <BackButton onPrev={onBack} />
          <WithdrawalAddressTitle />
        </Flex>
        <AgentWalletToPearlWallet />

        <Flex vertical gap={32}>
          {chainDetails?.name && (
            <DestinationChain chainName={chainDetails.name} />
          )}
          <AssetsFromAgentWallet />
          <AssetsFromStakingContract />
        </Flex>

        <Button type="primary" onClick={onWithdraw} block size="large">
          Withdraw &amp; Decommission Agent
        </Button>
      </Flex>
    </CardFlex>
  );
};
