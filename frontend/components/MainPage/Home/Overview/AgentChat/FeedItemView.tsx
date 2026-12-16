import { Button, Flex, Typography } from 'antd';
import Image from 'next/image';
import Markdown, { Components } from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import styled, { css } from 'styled-components';

import { COLOR, UNICODE_SYMBOLS } from '@/constants';
import { useServices } from '@/hooks';
import { FeedEventEntry, FeedEventField } from '@/types/AgentChat';
import { FeedItem, formatFeedTime } from '@/utils/agentChat';

import { CHAT_COPY } from './constants';

const { Text } = Typography;

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

/** What follows in the same day; none for the last item before a day tag or the feed end. */
export type FeedItemNext = 'event' | 'reply' | 'user';

/** The feed's gap between items; consecutive events get a tighter spacer instead. */
const ITEM_GAP = 24;
const EVENT_SPACER = 12;

/** How far above the next avatar or dot row the connector ends. */
const CONNECTOR_END_GAP = 8;

/** The column holding the agent's avatar or an event's dot. */
const LEAD_COLUMN_WIDTH = 20;
const AVATAR_SIZE = LEAD_COLUMN_WIDTH;

/** An event's title line; the dot sits centred on it. */
const TITLE_LINE_HEIGHT = 20;
const DOT_SIZE = 4;

type RowProps = { $next?: FeedItemNext; $hasConnector?: boolean };

/** Crosses the gap below an item; beside a user message it runs on into that row. */
const connectorBottom = (next?: FeedItemNext) =>
  next === 'user' ? -ITEM_GAP : CONNECTOR_END_GAP - ITEM_GAP;

const connectorLine = (top: number, bottom: number) => css`
  &::before {
    content: '';
    position: absolute;
    top: ${top}px;
    bottom: ${bottom}px;
    left: ${LEAD_COLUMN_WIDTH / 2 - 0.5}px;
    width: 1px;
    background: ${COLOR.BORDER_COLOR.NEUTRAL.DEFAULT};
  }
`;

const AgentRow = styled(Flex)<RowProps>`
  position: relative;

  && {
    padding-bottom: 16px;
    margin-bottom: ${({ $next }) => ($next ? ITEM_GAP : 0)}px;
  }

  ${({ $next, $hasConnector }) =>
    $hasConnector && connectorLine(AVATAR_SIZE + 6, connectorBottom($next))}
`;

const EventRow = styled(Flex)<RowProps>`
  position: relative;

  && {
    padding-bottom: ${({ $next }) =>
      $next === 'event' ? 8 + EVENT_SPACER : 8}px;
    margin-bottom: ${({ $next }) =>
      $next && $next !== 'event' ? ITEM_GAP : 0}px;
  }

  ${({ $next, $hasConnector }) =>
    $hasConnector &&
    connectorLine(
      (TITLE_LINE_HEIGHT + DOT_SIZE) / 2,
      $next === 'event' ? 0 : connectorBottom($next),
    )}
`;

const EventFields = styled(Flex)`
  && {
    padding-left: 24px;
  }
`;

const DotColumn = styled(Flex)`
  width: ${LEAD_COLUMN_WIDTH}px;
  height: ${TITLE_LINE_HEIGHT}px;
  flex: none;
`;

const Dot = styled.span`
  width: ${DOT_SIZE}px;
  height: ${DOT_SIZE}px;
  border-radius: 50%;
  background: ${COLOR.NEUTRAL_4};
`;

const UserMessage = styled(Flex)<RowProps>`
  position: relative;

  && {
    margin-bottom: ${({ $next }) => ($next ? ITEM_GAP : 0)}px;
  }

  ${({ $next, $hasConnector }) =>
    $hasConnector && connectorLine(0, connectorBottom($next))}
`;

const UserBubble = styled.div`
  max-width: 516px;
  margin-left: auto;
  padding: 12px 16px 10px;
  border-radius: 12px;
  background: ${COLOR.GRAY_1};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

// Wraps the time under the text when both don't fit on one line of the bubble.
const UserLine = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: last baseline;
  column-gap: 12px;
`;

// The 2 px sits above the wrapped time, and below the text when the time stays beside it.
const UserText = styled(Text)`
  && {
    margin-bottom: 2px;
  }
`;

const AgentText = styled(Typography)`
  min-width: 0;
  overflow-wrap: anywhere;

  p {
    margin: 0;
  }

  p + p {
    margin-top: 8px;
  }

  ul,
  ol {
    margin: 4px 0 8px;
    padding-left: 24px;
  }

  li {
    margin-bottom: 4px;
  }
`;

const TimeText = styled(Text)`
  && {
    flex: none;
    font-size: 12px;
    line-height: 16px;
    color: ${COLOR.TEXT_NEUTRAL_TERTIARY};
  }
`;

const AgentTime = styled(TimeText)`
  && {
    padding-top: 2px;
  }
`;

const UserTime = styled(TimeText)`
  && {
    margin-left: auto;
  }
`;

const AgentBody = styled(Flex)`
  flex: auto;
  min-width: 0;
`;

const FieldValue = ({ value, url }: FeedEventField) =>
  url && isWebUrl(url) ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {value} {UNICODE_SYMBOLS.EXTERNAL_LINK}
    </a>
  ) : (
    <Text className="text-sm font-weight-500">{value}</Text>
  );

const AGENT_MARKDOWN_COMPONENTS: Components = {
  a: ({ href, children }) =>
    href && isWebUrl(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  // An image would load from any host the reply names, with no click.
  img: ({ alt }) => <>{alt}</>,
};

type EventCardProps = {
  entry: FeedEventEntry;
  next?: FeedItemNext;
  hasConnector?: boolean;
};

const EventCard = ({ entry, next, hasConnector }: EventCardProps) => (
  <EventRow gap={16} $next={next} $hasConnector={hasConnector}>
    <DotColumn align="center" justify="center">
      <Dot />
    </DotColumn>
    <Flex vertical gap={8} className="flex-auto">
      <Flex align="baseline" gap={16}>
        <Text className="flex-auto can-select-text text-sm">{entry.title}</Text>
        <TimeText>{formatFeedTime(entry.ts)}</TimeText>
      </Flex>
      {entry.fields.length > 0 && (
        <EventFields vertical gap={4}>
          {entry.fields.map((field, index) => (
            <Flex
              key={`${field.label}-${index}`}
              gap={8}
              wrap
              className="can-select-text text-sm"
            >
              <Text className="text-sm text-neutral-tertiary">
                {field.label}:
              </Text>
              <FieldValue {...field} />
            </Flex>
          ))}
        </EventFields>
      )}
    </Flex>
  </EventRow>
);

const FAILURE_COPY: Record<NonNullable<FeedItem['failure']>, string> = {
  failed: CHAT_COPY.failed,
  'no-funds': CHAT_COPY.noFunds,
  unsaved: CHAT_COPY.unsaved,
  'cancelled-unsaved': CHAT_COPY.cancelledUnsaved,
  'still-acting': CHAT_COPY.stillActing,
};

type FailureRowProps = {
  failure: NonNullable<FeedItem['failure']>;
  onRetry?: () => void;
  onDismiss: () => void;
};

const FailureRow = ({ failure, onRetry, onDismiss }: FailureRowProps) => (
  <Flex justify="flex-end" align="center" gap={8} className="text-xs">
    <Text type="danger" className="text-xs">
      {FAILURE_COPY[failure]}
    </Text>
    {failure === 'failed' && onRetry && (
      <Button
        type="link"
        size="small"
        className="btn-text-link text-xs"
        onClick={onRetry}
      >
        {CHAT_COPY.tryAgain}
      </Button>
    )}
    <Button
      type="text"
      size="small"
      className="btn-text-link text-xs"
      onClick={onDismiss}
    >
      {CHAT_COPY.dismiss}
    </Button>
  </Flex>
);

type FeedItemViewProps = {
  item: FeedItem;
  next?: FeedItemNext;
  /** Whether the line joining the agent's entries passes this item. */
  hasConnector?: boolean;
  onRetry: (clientId: string) => void;
  onDismiss: (clientId: string) => void;
};

export const FeedItemView = ({
  item: { entry, failure },
  next,
  hasConnector,
  onRetry,
  onDismiss,
}: FeedItemViewProps) => {
  const { selectedAgentType } = useServices();

  if (entry.kind === 'event') {
    return <EventCard entry={entry} next={next} hasConnector={hasConnector} />;
  }

  if (entry.role === 'agent') {
    return (
      <AgentRow
        gap={16}
        align="flex-start"
        $next={next}
        $hasConnector={hasConnector}
      >
        <Image
          src={`/agent-${selectedAgentType}-icon.png`}
          width={AVATAR_SIZE}
          height={AVATAR_SIZE}
          alt={selectedAgentType}
          className="rounded-4 flex-none"
        />
        <AgentBody gap={40} align="flex-start">
          <AgentText className="flex-auto can-select-text text-sm">
            <Markdown
              remarkPlugins={[remarkGfm]}
              // Agents reply in HTML; sanitize it, since this runs in Electron.
              rehypePlugins={[rehypeRaw, rehypeSanitize]}
              components={AGENT_MARKDOWN_COMPONENTS}
            >
              {entry.text}
            </Markdown>
          </AgentText>
          <AgentTime>{formatFeedTime(entry.ts)}</AgentTime>
        </AgentBody>
      </AgentRow>
    );
  }

  return (
    <UserMessage vertical gap={8} $next={next} $hasConnector={hasConnector}>
      <UserBubble>
        <UserLine>
          <UserText className="can-select-text text-sm">{entry.text}</UserText>
          <UserTime>{formatFeedTime(entry.ts)}</UserTime>
        </UserLine>
      </UserBubble>
      {failure && (
        <FailureRow
          failure={failure}
          onRetry={() => onRetry(entry.client_id)}
          onDismiss={() => onDismiss(entry.client_id)}
        />
      )}
    </UserMessage>
  );
};
