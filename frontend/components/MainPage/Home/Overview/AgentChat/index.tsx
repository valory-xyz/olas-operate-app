import { Button, Flex, Typography } from 'antd';
import { useMemo, useState } from 'react';
import styled from 'styled-components';

import { CardFlex } from '@/components/ui';
import { AgentMap, COLOR } from '@/constants';
import { isActiveDeploymentStatus } from '@/constants/deployment';
import {
  useAgentActivity,
  useAgentChat,
  useAgentFeed,
  useServices,
} from '@/hooks';
import { buildFeedItems } from '@/utils/agentChat';

import { ChatAvailability, ChatInput } from './ChatInput';
import { ConnectSettingsButton } from './ConnectSettingsButton';
import { CHAT_COPY, SUGGESTED_QUESTIONS } from './constants';
import { DotField } from './DotField';
import { Feed } from './Feed';
import { AgentChatHeader } from './Header';
import { isLoaderRowShown, LoaderRow } from './LoaderRow';

const { Title, Text } = Typography;

const CHAT_CARD_HEIGHT = 480;

const ChatCard = styled(CardFlex)`
  height: ${CHAT_CARD_HEIGHT}px;

  .ant-card-body {
    height: 100%;
    padding: 0;
  }
`;

const EmptyTitle = styled(Title)`
  && {
    font-size: 24px;
    line-height: 32px;
    font-weight: 500;
    letter-spacing: -0.24px;
  }
`;

const StoppedFooter = styled(Flex)`
  && {
    padding: 20px 24px 24px;
  }
`;

const SuggestionButton = styled(Button)`
  border-color: ${COLOR.GRAY_3};
`;

type EmptyStateProps = {
  questions: string[];
  onPick: (question: string) => void;
};

const EmptyState = ({ questions, onPick }: EmptyStateProps) => (
  <Flex vertical flex={1} justify="center" align="center" gap={24}>
    <DotField />
    <EmptyTitle level={4} className="m-0">
      {CHAT_COPY.emptyTitle}
    </EmptyTitle>
    <Flex wrap justify="center" gap={8} className="px-24">
      {questions.map((question) => (
        <SuggestionButton
          key={question}
          size="small"
          onClick={() => onPick(question)}
        >
          {question}
        </SuggestionButton>
      ))}
    </Flex>
  </Flex>
);

type AgentChatProps = {
  openProfile: () => void;
};

/**
 * The Overview for agents with a chat: a compact header, then one feed of the
 * agent's events and the conversation, the agent's activity, and the input.
 */
export const AgentChat = ({ openProfile }: AgentChatProps) => {
  const { selectedService, selectedAgentType } = useServices();
  const { isAgentReachable, isAgentStarting } = useAgentActivity();
  const isConnect = selectedAgentType === AgentMap.Connect;
  const serviceConfigId = selectedService?.service_config_id;
  const deploymentStatus = selectedService?.deploymentStatus;

  // Stopped or never run: no input. Starting, stopping or down: the input is
  // shown but can't send, as the middleware only forwards while it runs.
  const isStopped = !isActiveDeploymentStatus(deploymentStatus);
  const availability: ChatAvailability = (() => {
    if (isAgentReachable) return 'ready';
    if (isAgentStarting) return 'starting';
    return 'unavailable';
  })();

  const [text, setText] = useState('');
  const feed = useAgentFeed(serviceConfigId);
  const chat = useAgentChat({ serviceConfigId, isAgentStopped: isStopped });

  const items = useMemo(() => {
    const allItems = buildFeedItems(feed.entries, chat.localMessages);
    return chat.isMessagesOnly
      ? allItems.filter(({ entry }) => entry.kind === 'message')
      : allItems;
  }, [chat.isMessagesOnly, chat.localMessages, feed.entries]);

  return (
    <Flex vertical gap={24}>
      <AgentChatHeader />
      <ChatCard $noBorder>
        <Flex vertical className="h-full">
          <Feed
            items={items}
            isLoading={feed.isLoading}
            isError={feed.isError}
            isPollError={feed.isPollError}
            hasOlder={feed.hasOlder}
            isFetchingOlder={feed.isFetchingOlder}
            isFetchOlderError={feed.isFetchOlderError}
            fetchOlder={feed.fetchOlder}
            emptyState={
              <EmptyState
                questions={SUGGESTED_QUESTIONS[selectedAgentType] ?? []}
                onPick={setText}
              />
            }
            onRetry={chat.retry}
            onDismiss={chat.dismiss}
            hasLoaderRow={isLoaderRowShown({
              isStopped,
              isPending: chat.isPending,
              isMessagesOnly: chat.isMessagesOnly,
            })}
          />
          <LoaderRow
            isStopped={isStopped}
            isPending={chat.isPending}
            isStillThinking={chat.isStillThinking}
            isMessagesOnly={chat.isMessagesOnly}
          />
          {isStopped ? (
            <StoppedFooter justify="center">
              <Text className="text-sm text-neutral-tertiary">
                {CHAT_COPY.startToChat}
              </Text>
            </StoppedFooter>
          ) : (
            <ChatInput
              text={text}
              onTextChange={setText}
              onSend={() => chat.send(text.trim())}
              availability={availability}
              isMessagesOnly={chat.isMessagesOnly}
              onMessagesOnlyChange={chat.setMessagesOnly}
              isBusyNoticeOpen={chat.isBusyNoticeOpen}
              onBusyNoticeClose={chat.closeBusyNotice}
              extraAction={
                isConnect && (
                  <ConnectSettingsButton
                    isAgentReachable={isAgentReachable}
                    openProfile={openProfile}
                  />
                )
              }
            />
          )}
        </Flex>
      </ChatCard>
    </Flex>
  );
};
