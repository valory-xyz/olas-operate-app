import { Flex, Typography } from 'antd';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';

import { AgentMap, AgentType } from '@/constants/agent';
import { COLOR } from '@/constants/colors';

import {
  AGENTS_FUN_ONBOARDING_STEPS,
  BASIUS_ONBOARDING_STEPS,
  CONNECT_ONBOARDING_STEPS,
  MODIUS_ONBOARDING_STEPS,
  OPTIMUS_ONBOARDING_STEPS,
  PETT_AI_ONBOARDING_STEPS,
  POLYSTRAT_ONBOARDING_STEPS,
  PREDICTION_ONBOARDING_STEPS,
} from './constants';
import {
  IntroductionStep,
  IntroductionStepStyles,
  OnboardingStep,
} from './IntroductionStep';

const { Text } = Typography;

const Dot = styled.div<{ $isActive: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $isActive }) =>
    $isActive
      ? `linear-gradient(180deg, ${COLOR.PURPLE} 0%, ${COLOR.PURPLE_DEEP} 100%)`
      : COLOR.GRAY_3};
`;

const onboardingStepsMap: Record<AgentType, OnboardingStep[]> = {
  [AgentMap.PredictTrader]: PREDICTION_ONBOARDING_STEPS,
  [AgentMap.AgentsFun]: AGENTS_FUN_ONBOARDING_STEPS,
  [AgentMap.Modius]: MODIUS_ONBOARDING_STEPS,
  [AgentMap.Optimus]: OPTIMUS_ONBOARDING_STEPS,
  [AgentMap.Basius]: BASIUS_ONBOARDING_STEPS,
  [AgentMap.PettAi]: PETT_AI_ONBOARDING_STEPS,
  [AgentMap.Polystrat]: POLYSTRAT_ONBOARDING_STEPS,
  [AgentMap.Connect]: CONNECT_ONBOARDING_STEPS,
};

type AgentIntroductionProps = {
  agentType?: AgentType;
  renderFundingRequirements?: (desc: OnboardingStep['desc']) => ReactNode;
  renderAgentSelection?: () => ReactNode;
  /** Fill the parent's height and pin nav + selection to the bottom. */
  fillHeight?: boolean;
  /**
   * Incrementing this value jumps back to the first slide. Used to bring the
   * user to the chain selector when "Select agent" is clicked with no chain.
   */
  goToFirstStepSignal?: number;
} & {
  styles?: IntroductionStepStyles;
};

/**
 * Display the about (introduction) of an agent.
 */
export const AgentIntroduction = ({
  agentType,
  renderFundingRequirements,
  renderAgentSelection,
  fillHeight = false,
  goToFirstStepSignal,
  styles,
}: AgentIntroductionProps) => {
  const [onboardingStep, setOnboardingStep] = useState(0);

  // Reset onboarding step when selected agent changes
  useEffect(() => setOnboardingStep(0), [agentType]);

  // Jump back to the first slide when the caller signals it.
  useEffect(() => {
    if (goToFirstStepSignal) setOnboardingStep(0);
  }, [goToFirstStepSignal]);

  // Skip the first step if renderFundingRequirements is provided
  // as first step is funding requirements details and description.
  const steps = (agentType ? onboardingStepsMap[agentType] : []).slice(
    renderFundingRequirements ? 0 : 1,
  );

  const onNextStep = useCallback(() => {
    if (onboardingStep === steps.length - 1) return;
    setOnboardingStep(onboardingStep + 1);
  }, [onboardingStep, steps.length]);

  const onPreviousStep = useCallback(() => {
    if (onboardingStep === 0) return;
    setOnboardingStep(onboardingStep - 1);
  }, [onboardingStep]);

  if (steps.length === 0) {
    return (
      <Flex
        align="center"
        justify="center"
        className="w-full"
        style={fillHeight ? { height: '100%' } : undefined}
      >
        <Text>Select an agent.</Text>
      </Flex>
    );
  }

  return (
    <IntroductionStep
      title={steps[onboardingStep]?.title}
      desc={steps[onboardingStep]?.desc}
      imgSrc={steps[onboardingStep]?.imgSrc}
      helper={steps[onboardingStep]?.helper}
      fillHeight={fillHeight}
      renderFundingRequirements={renderFundingRequirements}
      onPrev={onboardingStep === 0 ? undefined : onPreviousStep}
      onNext={onboardingStep === steps.length - 1 ? undefined : onNextStep}
      renderDot={() =>
        steps.map((_, index) => (
          <Dot key={index} $isActive={index === onboardingStep} />
        ))
      }
      renderAgentSelection={renderAgentSelection}
      // The caller's styles win, so a container can lift a step's own limits.
      styles={{ ...(steps[onboardingStep]?.styles || {}), ...(styles || {}) }}
    />
  );
};
