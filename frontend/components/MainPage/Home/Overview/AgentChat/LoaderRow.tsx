import { Flex, Typography } from 'antd';
import { isNil } from 'lodash';
import { useMemo } from 'react';
import {
  TbRosetteDiscountCheck,
  TbRosetteDiscountCheckFilled,
} from 'react-icons/tb';
import styled, { css, keyframes } from 'styled-components';
import { useBoolean } from 'usehooks-ts';

import { Tooltip } from '@/components/ui';
import { COLOR, CONNECT_HARNESS_LABELS } from '@/constants';
import { isActiveDeploymentStatus } from '@/constants/deployment';
import {
  useActivityGoal,
  useAgentActivity,
  useConnectSession,
  useEpochWorkStatus,
  useRewardContext,
  useServices,
} from '@/hooks';
import { deriveIsActivityGoalMet } from '@/utils/activityGoal';

import { AgentActivityModal } from '../AgentInfo/AgentActivity/AgentActivityModal';
import { CHAT_COPY } from './constants';

const { Text } = Typography;

const BADGES_TOOLTIP_WIDTH = 348;

type Tone = 'active' | 'still';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;

// Width and height are whole multiples of background-size so no dot is clipped.
const ActivityDots = styled.span<{ $tone: Tone }>`
  flex: none;
  width: 20px;
  height: 20px;
  background-image: radial-gradient(
    circle,
    ${({ $tone }) =>
        $tone === 'active' ? COLOR.PURPLE : COLOR.TEXT_NEUTRAL_DISABLED}
      1.4px,
    transparent 1.6px
  );
  background-size: 4px 4px;
  ${({ $tone }) =>
    $tone === 'active' &&
    css`
      animation: ${pulse} 1.4s ease-in-out infinite;
    `}
`;

const RowText = styled(Text)<{ $tone: Tone }>`
  color: ${({ $tone }) =>
    $tone === 'active' ? COLOR.PURPLE : COLOR.TEXT_NEUTRAL_TERTIARY};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

/** Holds the dots and the label; pads them in when the row is clickable. */
const Status = styled(Flex)<{ $isClickable: boolean }>`
  && {
    min-width: 0;
    height: 28px;
    padding: ${({ $isClickable }) => ($isClickable ? '0 4px 0 8px' : 0)};
    border-radius: 8px;
  }
`;

const Row = styled(Flex)<{ $isClickable: boolean }>`
  && {
    height: 28px;
    margin: 16px 0;
    padding: 0 18px 0 ${({ $isClickable }) => ($isClickable ? 16 : 24)}px;
    cursor: ${({ $isClickable }) => ($isClickable ? 'pointer' : 'default')};
  }

  ${({ $isClickable }) =>
    $isClickable &&
    css`
      &:hover ${RowText} {
        color: ${COLOR.PURPLE_DEEP};
      }
    `}
`;

const BadgesFrame = styled(Flex)`
  && {
    height: 28px;
    padding: 0 6px;
    border-radius: 8px;
  }
`;

const StatusLabel = styled.span`
  color: ${COLOR.TEXT_NEUTRAL_TERTIARY};
`;

const StatusValue = styled.span`
  font-weight: 500;
`;

const Badge = ({ isDone }: { isDone: boolean }) =>
  isDone ? (
    <TbRosetteDiscountCheckFilled
      fontSize={16}
      color={COLOR.PURPLE}
      data-testid="badge-done"
    />
  ) : (
    <TbRosetteDiscountCheck
      fontSize={16}
      color={COLOR.NEUTRAL_4}
      data-testid="badge-pending"
    />
  );

/** Activity rewards and the daily activity target, grey until reached. */
const RewardBadges = () => {
  const { selectedService } = useServices();
  const { isEpochTargetMet, stakingRewardsDetails } = useRewardContext();
  const { activityGoal } = useActivityGoal(selectedService?.service_config_id);
  const tsCheckpoint = stakingRewardsDetails?.tsCheckpoint;

  const isRewardsEarned = isEpochTargetMet === true;
  const isTargetReached =
    !isNil(tsCheckpoint) &&
    deriveIsActivityGoalMet(activityGoal, tsCheckpoint) === true;

  return (
    <Tooltip
      placement="topRight"
      styles={{ body: { width: BADGES_TOOLTIP_WIDTH } }}
      title={
        <Flex vertical gap={8} className="text-sm">
          <Flex vertical gap={4}>
            <Flex justify="space-between" gap={16}>
              <StatusLabel>{CHAT_COPY.activityRewards}:</StatusLabel>
              <StatusValue>
                {isRewardsEarned ? CHAT_COPY.earned : CHAT_COPY.notEarned}
              </StatusValue>
            </Flex>
            <Flex justify="space-between" gap={16}>
              <StatusLabel>{CHAT_COPY.dailyActivityTarget}:</StatusLabel>
              <StatusValue>
                {isTargetReached ? CHAT_COPY.reached : CHAT_COPY.notReached}
              </StatusValue>
            </Flex>
          </Flex>
          <span>{CHAT_COPY.targetHint}</span>
        </Flex>
      }
    >
      <BadgesFrame
        gap={2}
        align="center"
        className="flex-none"
        data-testid="reward-badges"
      >
        <Badge isDone={isRewardsEarned} />
        <Badge isDone={isTargetReached} />
      </BadgesFrame>
    </Tooltip>
  );
};

type LoaderRowShownArgs = {
  isStopped: boolean;
  isPending: boolean;
  isMessagesOnly: boolean;
};

/** Whether LoaderRow renders anything, for the feed above it to space its end. */
export const isLoaderRowShown = ({
  isStopped,
  isPending,
  isMessagesOnly,
}: LoaderRowShownArgs) => !isStopped && (isPending || !isMessagesOnly);

type LoaderRowProps = {
  isPending: boolean;
  isStillThinking: boolean;
  isMessagesOnly: boolean;
};

/**
 * One line above the input: the agent's current step, a pending reply, or why
 * it isn't working. Absent while the agent is stopped or has never run.
 */
export const LoaderRow = ({
  isPending,
  isStillThinking,
  isMessagesOnly,
}: LoaderRowProps) => {
  const { selectedService, selectedAgentConfig } = useServices();
  const {
    deploymentDetails,
    isAgentActive,
    isAgentStarting,
    isServiceDeploying,
  } = useAgentActivity();
  const { workStatus } = useEpochWorkStatus();
  const { isConnect, hasSessionThisRun, sessionHarness } = useConnectSession();
  const {
    value: isModalOpen,
    setTrue: openModal,
    setFalse: closeModal,
  } = useBoolean(false);

  const rounds = useMemo(
    () => [...(deploymentDetails?.healthcheck?.rounds ?? [])].reverse(),
    [deploymentDetails?.healthcheck?.rounds],
  );
  const roundsInfo = deploymentDetails?.healthcheck?.rounds_info;
  const canOpenModal = !isConnect && isAgentActive && rounds.length > 0;

  const state = useMemo((): {
    text: string;
    tone: Tone;
    tooltip?: string;
  } | null => {
    if (isPending) {
      return {
        text: isStillThinking ? CHAT_COPY.stillThinking : CHAT_COPY.thinking,
        tone: 'active',
      };
    }
    if (isMessagesOnly) return null;
    if (isServiceDeploying) return { text: CHAT_COPY.loading, tone: 'active' };
    if (!isAgentActive) return { text: CHAT_COPY.notRunning, tone: 'still' };
    if (isAgentStarting) return { text: CHAT_COPY.loading, tone: 'active' };
    if (isConnect) {
      if (!hasSessionThisRun) {
        return { text: CHAT_COPY.connectReady, tone: 'still' };
      }
      const tool = sessionHarness && CONNECT_HARNESS_LABELS[sessionHarness];
      return {
        text: tool
          ? CHAT_COPY.connectWorkingIn(tool)
          : CHAT_COPY.connectWorking,
        tone: 'active',
      };
    }
    if (workStatus === 'no-markets-standby') {
      return {
        text: CHAT_COPY.noMarketsStandby,
        tone: 'still',
        tooltip: CHAT_COPY.noMarketsStandbyTooltip,
      };
    }
    if (workStatus === 'standby') {
      return { text: CHAT_COPY.standby, tone: 'still' };
    }
    if (rounds.length > 0) {
      const currentRound = rounds[0];
      return {
        text: roundsInfo?.[currentRound]?.name || currentRound,
        tone: 'active',
      };
    }
    return { text: CHAT_COPY.running, tone: 'active' };
  }, [
    hasSessionThisRun,
    isAgentActive,
    isAgentStarting,
    isConnect,
    isMessagesOnly,
    isPending,
    isServiceDeploying,
    isStillThinking,
    rounds,
    roundsInfo,
    sessionHarness,
    workStatus,
  ]);

  const isStopped = !isActiveDeploymentStatus(
    selectedService?.deploymentStatus,
  );
  if (!isLoaderRowShown({ isStopped, isPending, isMessagesOnly })) return null;
  if (!state) return null;

  const isClickable = canOpenModal && !isPending;

  return (
    <>
      <Row
        align="center"
        gap={12}
        $isClickable={isClickable}
        onClick={isClickable ? openModal : undefined}
        data-testid="loader-row"
      >
        <Status
          align="center"
          gap={16}
          flex="auto"
          $isClickable={isClickable}
          data-testid="loader-status"
        >
          <ActivityDots $tone={state.tone} />
          <RowText $tone={state.tone} className="flex-auto text-sm">
            {state.tooltip ? (
              <Tooltip title={state.tooltip}>
                <span>{state.text}</span>
              </Tooltip>
            ) : (
              state.text
            )}
          </RowText>
        </Status>
        {!isMessagesOnly && selectedAgentConfig.hasStaking && <RewardBadges />}
      </Row>
      <AgentActivityModal
        open={isModalOpen && canOpenModal}
        onClose={closeModal}
        rounds={rounds}
        roundsInfo={roundsInfo}
      />
    </>
  );
};
