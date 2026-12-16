import { InfoCircleOutlined, SettingOutlined } from '@ant-design/icons';
import { Flex, Modal, Typography } from 'antd';
import Image from 'next/image';
import { useState } from 'react';
import { LuInfo } from 'react-icons/lu';
import styled from 'styled-components';

import { AgentIntroduction } from '@/components/AgentIntroduction';
import {
  CardFlex,
  ChainLogo,
  Tooltip,
  useContentTransitionValue,
} from '@/components/ui';
import { CHAIN_CONFIG } from '@/config/chains';
import { COLOR, PAGES } from '@/constants';
import { useAutoRunContext } from '@/context/AutoRunProvider';
import { usePageState, useServices } from '@/hooks';

import { AgentActivity } from './AgentActivity';
import { AgentDeprecationAlert } from './AgentDeprecationAlert';
import { AgentDisabledAlert } from './AgentDisabledAlert';
import { AgentRunButton } from './AgentRunButton';
import { ConnectSessionAlert } from './ConnectSessionAlert';

const { Title, Text } = Typography;

const AgentInfoContainer = styled.div`
  position: relative;
`;

export const IconButton = styled(Flex)`
  padding: 8px;
  cursor: pointer;
  border-radius: 10px;
  background: ${COLOR.WHITE};
  border: 1px solid ${COLOR.GRAY_3};

  &:hover {
    background: ${COLOR.GRAY_1};
  }
`;

/** The chat header's small neutral button; the old home header keeps IconButton. */
export const CompactIconButton = styled(Flex)`
  && {
    padding: 6px;
    cursor: pointer;
    border-radius: 8px;
    background: ${COLOR.WHITE};
    box-shadow: var(--bevel-neutral-default);
    transition:
      background 0.2s ease,
      box-shadow 0.1s ease;
  }

  &&:hover {
    background: ${COLOR.GRAY_1};
    box-shadow: var(--bevel-neutral-hover);
  }

  &&:active {
    background: ${COLOR.GRAY_3};
    box-shadow: var(--bevel-neutral-active);
  }
`;

const AutoRunAlertContainer = styled(Flex)`
  background-color: ${COLOR.PURPLE_LIGHT_3};
  border-radius: 6px;
  padding: 2px 8px;
`;

export const AutoRunAlert = () => (
  <Flex align="self-end" style={{ height: 40 }}>
    <Tooltip
      title="Selected agents will run in sequence automatically. To change which agents are included, use the auto-run toggle."
      styles={{ body: { width: 324 } }}
    >
      <AutoRunAlertContainer align="center" gap={6}>
        <Text className="text-sm text-primary">Auto-run is on</Text>
        <LuInfo color={COLOR.PRIMARY} />
      </AutoRunAlertContainer>
    </Tooltip>
  </Flex>
);

type AboutAgentProps = { isCompact?: boolean };

export const AboutAgent = ({ isCompact }: AboutAgentProps) => {
  const { selectedAgentType } = useServices();
  const [isAboutAgentModalOpen, setIsAboutAgentModalOpen] = useState(false);
  const openModal = () => setIsAboutAgentModalOpen(true);

  return (
    <>
      {isCompact ? (
        <CompactIconButton align="center" justify="center" onClick={openModal}>
          <LuInfo size={16} />
        </CompactIconButton>
      ) : (
        <IconButton align="center" justify="center" onClick={openModal}>
          <InfoCircleOutlined style={{ fontSize: 20 }} />
        </IconButton>
      )}
      {isAboutAgentModalOpen && (
        <Modal
          open
          onCancel={() => setIsAboutAgentModalOpen(false)}
          title="About Agent"
          footer={null}
          width={460}
          style={{ top: 40 }}
          // No side padding: the illustration runs edge to edge.
          styles={{
            content: { padding: '32px 0 24px' },
            header: { padding: '0 32px', marginBottom: 24 },
          }}
        >
          <AgentIntroduction
            agentType={selectedAgentType}
            styles={{ imageHeight: 'none', descPadding: '0 32px' }}
          />
        </Modal>
      )}
    </>
  );
};

const useHomeChain = () => {
  const { selectedAgentConfig } = useServices();
  const chainId = selectedAgentConfig.evmHomeChainId;
  const chainName = CHAIN_CONFIG[chainId]?.name;
  return {
    chainId,
    chainName,
    tooltip: `${selectedAgentConfig.displayName} is operating on ${chainName} chain`,
  };
};

export const ChainBadge = () => {
  const { chainId, chainName, tooltip } = useHomeChain();

  if (!chainName) return null;
  return (
    <Tooltip title={tooltip}>
      <IconButton align="center" justify="center" style={{ padding: 10 }}>
        <ChainLogo chainId={chainId} size={16} />
      </IconButton>
    </Tooltip>
  );
};

/** The home chain's logo alone, for next to the agent's name. */
export const HomeChainLogo = () => {
  const { chainId, chainName, tooltip } = useHomeChain();

  if (!chainName) return null;
  return (
    <Tooltip title={tooltip}>
      <Flex className="flex-none">
        <ChainLogo chainId={chainId} size={16} />
      </Flex>
    </Tooltip>
  );
};

/** Banners shown under the agent's name and run button. */
export const AgentInfoAlerts = () => {
  const { selectedAgentConfig } = useServices();
  return (
    <>
      <AgentDisabledAlert />
      <ConnectSessionAlert />
      {selectedAgentConfig.shutdownDate && (
        <AgentDeprecationAlert
          agentName={selectedAgentConfig.displayName}
          shutdownDate={selectedAgentConfig.shutdownDate}
        />
      )}
    </>
  );
};

export const AgentInfo = () => {
  const { goto } = usePageState();
  const {
    selectedAgentType,
    selectedAgentConfig,
    selectedAgentNameOrFallback,
  } = useServices();
  const { enabled: isAutoRunEnabled } = useAutoRunContext();

  const { isX402Enabled } = selectedAgentConfig;
  const displayedAgentType = useContentTransitionValue(selectedAgentType);
  const displayedAgentName = useContentTransitionValue(
    selectedAgentNameOrFallback,
  );

  return (
    <Flex vertical>
      <CardFlex $noBorder>
        <AgentInfoContainer>
          <Flex justify="start" align="center" gap={24}>
            <Image
              key={displayedAgentType}
              src={`/agent-${displayedAgentType}-icon.png`}
              width={88}
              height={88}
              alt={displayedAgentType}
              className="rounded-12"
            />
            <Flex className="w-full" vertical align="flex-start">
              <Flex
                gap={12}
                justify="space-between"
                align="center"
                className="mb-16 w-full"
              >
                <Title level={5} className="m-0">
                  {displayedAgentName}
                </Title>
                <Flex gap={8} align="center">
                  <ChainBadge />
                  <AboutAgent />
                  {isX402Enabled
                    ? null
                    : selectedAgentConfig.requiresSetup && (
                        <Tooltip title="Agent settings" isSingleLine>
                          <IconButton
                            align="center"
                            justify="center"
                            onClick={() => goto(PAGES.UpdateAgentTemplate)}
                          >
                            <SettingOutlined style={{ fontSize: 20 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                </Flex>
              </Flex>
              {isAutoRunEnabled ? <AutoRunAlert /> : <AgentRunButton />}
            </Flex>
          </Flex>
          <AgentInfoAlerts />
        </AgentInfoContainer>
      </CardFlex>

      <AgentActivity key={displayedAgentType} />
    </Flex>
  );
};
