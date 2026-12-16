import { Button, Checkbox, Flex, Typography } from 'antd';
import { MouseEvent, useCallback, useState } from 'react';
import { TbCircleCheck } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR, SETUP_SCREEN } from '@/constants';
import { useElectronApi, useSetup } from '@/hooks';

const { Title: AntTitle, Text } = Typography;

const Title = styled(AntTitle)`
  font-weight: 500 !important;
  margin: 0 !important;
`;

const CheckIconBox = styled.span`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
`;

const OwnYourAgentCard = styled(Flex)`
  background: ${COLOR.BACKGROUND};
  padding: 24px;
  border-radius: 12px;
`;

const CustomCheckbox = styled(Checkbox)`
  .ant-checkbox {
    align-self: start;
  }
`;

const ownYourAgentsList = [
  'This is open-source software, you can inspect it all.',
  'You are self-custodying your agents, they are yours and yours only.',
  "You are self-custodying your funds, you're in control.",
  'You take responsibility, these are your agents and you take care of them.',
] as const;

const OwnYourAgents = () => (
  <OwnYourAgentCard vertical gap={16}>
    <Title level={4} className="text-center text-base leading-24">
      Own your AI agents
    </Title>
    <Text type="secondary" className="text-sm">
      Pearl is designed so that:
    </Text>
    {ownYourAgentsList.map((item, index) => (
      <Flex key={index} align="start" justify="start" gap={6}>
        <CheckIconBox>
          <TbCircleCheck size={18} color={COLOR.SUCCESS} />
        </CheckIconBox>
        <Text type="secondary" className="text-sm">
          {item}
        </Text>
      </Flex>
    ))}
  </OwnYourAgentCard>
);

export const SetupWelcomeCreate = () => {
  const { goto } = useSetup();
  const [isFormValid, setIsFormValid] = useState(false);
  const { termsAndConditionsWindow } = useElectronApi();

  const onTermsClick = useCallback(
    (e: MouseEvent) => {
      e.preventDefault();
      termsAndConditionsWindow?.show?.();
    },
    [termsAndConditionsWindow],
  );

  return (
    <Flex vertical gap={24} style={{ marginTop: 24 }}>
      <Title level={4} className="text-center text-lg">
        Hi, let&apos;s get you set up!
      </Title>

      <Flex vertical gap={16}>
        <OwnYourAgents />

        <CustomCheckbox
          onChange={(e) => setIsFormValid(e.target.checked)}
          className="text-xs text-neutral-secondary"
        >
          By downloading, installing, or using the Pearl Application, you
          acknowledge and agree to be bound by the{' '}
          <a onClick={onTermsClick}>Pearl Terms</a>, including the related terms
          and privacy policies of{' '}
          <a
            target="_blank"
            rel="noopener noreferrer"
            href="https://valory.xyz/terms"
          >
            Valory
          </a>
          ,{' '}
          <a target="_blank" rel="noopener noreferrer" href="https://pearl.you">
            the Pearl Site
          </a>
          ,{' '}
          <a
            target="_blank"
            rel="noopener noreferrer"
            href="https://olas.network/"
          >
            the Olas Site
          </a>
          , and any additional Third-Party Integrations you may choose to access
          via Pearl Application, each under their own applicable terms.
        </CustomCheckbox>
      </Flex>

      <Flex vertical gap={16}>
        <Button
          color="primary"
          type="primary"
          size="large"
          disabled={!isFormValid}
          onClick={() => goto(SETUP_SCREEN.SetupPassword)}
        >
          Sign Up
        </Button>
        <Button
          type="link"
          size="small"
          onClick={() => goto(SETUP_SCREEN.AccountRecovery)}
        >
          I already have an account
        </Button>
      </Flex>
    </Flex>
  );
};
