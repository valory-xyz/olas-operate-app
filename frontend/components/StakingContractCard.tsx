import { Flex, Popover, Typography } from 'antd';
import { ReactNode } from 'react';
import { LuInfo } from 'react-icons/lu';
import { TbLock, TbSparkles, TbSquareRoundedPercentage } from 'react-icons/tb';
import styled from 'styled-components';

import { CardFlex } from '@/components/ui/CardFlex';
import { Divider } from '@/components/ui/Divider';
import { STAKING_PROGRAMS } from '@/config/stakingPrograms';
import {
  COLOR,
  GOVERN_APP_URL,
  NA,
  SHADOW,
  StakingProgramId,
} from '@/constants';
import { useServices } from '@/hooks';
import { useStakingContractContext } from '@/hooks/useStakingContractDetails';
import { isNoStakingProgram } from '@/utils/stakingProgram';

import { useEachStakingDetails } from './SelectStakingPage/hooks/useStakingDetails';

const { Text, Title } = Typography;

const ContractCard = styled(CardFlex)<{ $isView?: boolean }>`
  width: 360px;
  border-color: ${COLOR.WHITE};

  ${(props) =>
    props.$isView &&
    `width: 342px;
    padding-bottom: 24px;`}
`;

const CONFIGURATION_POPOVER_STYLES = {
  body: { borderRadius: 12, boxShadow: SHADOW.POPOVER_EDGED },
};

type ConfigurationDetailsProps = {
  id: string | undefined;
  name: string | undefined;
  slots: string;
};
const ConfigurationDetails = ({
  id,
  name,
  slots,
}: ConfigurationDetailsProps) => {
  return (
    <Flex vertical gap={12} style={{ minWidth: 300 }}>
      <Flex vertical gap={8}>
        <Flex align="center" gap={6}>
          <Text className="text-sm text-neutral-tertiary">Contract name:</Text>
          <Text className="text-sm">{name ?? NA}</Text>
        </Flex>

        <Flex align="center" gap={6}>
          <Text className="text-sm text-neutral-tertiary">
            Available slots:
          </Text>
          <Text className="text-sm">{slots}</Text>
        </Flex>
      </Flex>

      {id && (
        <a
          href={`${GOVERN_APP_URL}/contracts/${id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Flex align="center" gap={6}>
            <Text className="text-sm text-primary">View more details</Text>
            <Text className="text-primary" style={{ fontSize: 10 }}>
              ↗
            </Text>
          </Flex>
        </a>
      )}
    </Flex>
  );
};

type StakingContractCardProps = {
  stakingProgramId: StakingProgramId;
  renderAction?: () => ReactNode;
};

const RewardAndDeposit = ({
  reward,
  deposit,
}: {
  reward: ReactNode;
  deposit: ReactNode;
}) => (
  <Flex vertical gap={12} className="px-24 pt-24">
    <Flex align="center" gap={10}>
      <TbSparkles size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
      <Text type="secondary">{reward} OLAS – activity reward</Text>
    </Flex>

    <Flex align="center" gap={10}>
      <TbLock size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
      <Text type="secondary">{deposit} OLAS – required deposit</Text>
    </Flex>
  </Flex>
);

/** The Unstaked option of an agent whose staking is optional: no contract. */
const UnstakedContractCard = ({
  renderAction,
}: Pick<StakingContractCardProps, 'renderAction'>) => (
  <ContractCard $noBodyPadding $isView={!renderAction}>
    <Flex align="center" className="px-24 py-24">
      <Title level={3} className="m-0">
        Unstaked
      </Title>
    </Flex>

    <Divider />

    <RewardAndDeposit reward={0} deposit={0} />

    {renderAction?.()}
  </ContractCard>
);

export const StakingContractCard = (props: StakingContractCardProps) =>
  isNoStakingProgram(props.stakingProgramId) ? (
    <UnstakedContractCard renderAction={props.renderAction} />
  ) : (
    <ProgramContractCard {...props} />
  );

const ProgramContractCard = ({
  stakingProgramId,
  renderAction,
}: StakingContractCardProps) => {
  const { selectedAgentConfig } = useServices();
  const stakingProgramMeta =
    STAKING_PROGRAMS[selectedAgentConfig.evmHomeChainId]?.[stakingProgramId];
  const { allStakingContractDetailsRecord } = useStakingContractContext();
  const contractDetails = allStakingContractDetailsRecord?.[stakingProgramId];
  const { slotsLeft, totalSlots } = useEachStakingDetails(stakingProgramId);

  return (
    <ContractCard $noBodyPadding $isView={!renderAction}>
      <Flex align="center" justify="space-between" className="px-24 py-24">
        <Flex align="center" gap={10}>
          <TbSquareRoundedPercentage
            size={20}
            color={COLOR.TEXT_NEUTRAL_TERTIARY}
          />
          <Flex align="baseline" gap={8}>
            <Title level={3} className="m-0">
              {contractDetails?.apy}%
            </Title>
            <Text type="secondary">APR</Text>
          </Flex>
        </Flex>
        <Popover
          arrow={false}
          styles={CONFIGURATION_POPOVER_STYLES}
          title="Configuration details"
          content={
            <ConfigurationDetails
              name={stakingProgramMeta?.name}
              id={stakingProgramMeta?.id}
              slots={`${slotsLeft} / ${totalSlots}`}
            />
          }
        >
          <LuInfo style={{ color: COLOR.TEXT_NEUTRAL_TERTIARY }} />
        </Popover>
      </Flex>

      <Divider />

      <RewardAndDeposit
        reward={<>~{contractDetails?.rewardsPerWorkPeriod?.toFixed(2)}</>}
        deposit={contractDetails?.olasStakeRequired}
      />

      {renderAction?.()}
    </ContractCard>
  );
};
