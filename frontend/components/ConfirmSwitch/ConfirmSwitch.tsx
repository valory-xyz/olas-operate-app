import { Flex, Typography } from 'antd';
import { TbArrowRight } from 'react-icons/tb';
import styled from 'styled-components';

import { MainContentContainer } from '@/components/ui';
import { COLOR, PAGES, SHADOW } from '@/constants';
import { usePageState, useStakingContracts, useStakingProgram } from '@/hooks';

import { BackButton } from '../ui/BackButton';
import { ConfirmSwitchSection } from './components/ConfirmSwitchSection';
import { ContractCard } from './components/ContractCard';

const { Title, Text } = Typography;

const CircularIconContainer = styled(Flex)`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  background-color: ${COLOR.WHITE};
  box-shadow: ${SHADOW.CARD};
`;

export const ConfirmSwitch = () => {
  const { goto } = usePageState();
  const { stakingProgramIdToMigrateTo } = useStakingProgram();
  const { currentStakingProgramId } = useStakingContracts();

  if (!currentStakingProgramId || !stakingProgramIdToMigrateTo) return null;

  return (
    <MainContentContainer vertical>
      <BackButton onPrev={() => goto(PAGES.SelectStaking)} />
      <Title level={3} className="my-12">
        Confirm Switch
      </Title>
      <Text type="secondary">
        Review contract details and confirm. Changes will take effect
        immediately.
      </Text>

      <Flex gap={12} className="mt-32" align="center">
        <ContractCard
          stakingProgramId={currentStakingProgramId}
          isCurrentStakingProgram={true}
        />
        <CircularIconContainer align="center" justify="center">
          <TbArrowRight size={16} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
        </CircularIconContainer>
        <ContractCard
          stakingProgramId={stakingProgramIdToMigrateTo}
          isCurrentStakingProgram={false}
        />
      </Flex>

      <ConfirmSwitchSection />
    </MainContentContainer>
  );
};
