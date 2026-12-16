import { Button, Flex, Typography } from 'antd';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TbChevronDown } from 'react-icons/tb';
import styled, { css } from 'styled-components';

import { LoadingSpinner } from '@/components/ui';
import { COLOR, SHADOW } from '@/constants';
import { FeedItem, formatFeedDay } from '@/utils/agentChat';

import { CHAT_COPY } from './constants';
import { FeedItemNext, FeedItemView } from './FeedItemView';

const { Text } = Typography;

/** Distance from an edge, in px, that still counts as being at it. */
const EDGE_THRESHOLD = 80;

const FeedContainer = styled.div`
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
`;

const ScrollArea = styled.div<{ $hasLoaderRow: boolean }>`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 24px 24px ${({ $hasLoaderRow }) => ($hasLoaderRow ? 0 : 16)}px 24px;
`;

const DayTag = styled.div<{ $isFloating: boolean }>`
  position: sticky;
  top: 0;
  z-index: 1;
  align-self: center;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid ${COLOR.GRAY_3};
  background: ${COLOR.BACKGROUND};
  font-size: 12px;
  line-height: 16px;
  color: ${COLOR.TEXT_NEUTRAL_TERTIARY};
  ${({ $isFloating }) =>
    $isFloating &&
    css`
      background: ${COLOR.WHITE_A75};
      backdrop-filter: blur(10px);
      box-shadow: ${SHADOW.FLOATING_TAG};
      color: ${COLOR.TEXT_NEUTRAL_SECONDARY};
    `}
`;

const JumpToLatestButton = styled(Button)`
  position: absolute;
  right: 24px;
  bottom: 8px;
  z-index: 2;

  &&& {
    width: 32px;
    height: 32px;
    box-shadow: var(--bevel-neutral-default), ${SHADOW.CARD_NEAR};
  }

  &&&:not(:disabled):not(.ant-btn-disabled):hover {
    box-shadow: var(--bevel-neutral-hover), ${SHADOW.CARD_NEAR};
  }

  &&&:not(:disabled):not(.ant-btn-disabled):focus-visible,
  &&&:not(:disabled):not(.ant-btn-disabled):active {
    box-shadow: var(--bevel-neutral-active), ${SHADOW.CARD_NEAR};
  }
`;

const EmptyStateArea = styled(Flex)`
  && {
    padding: 32px 0 16px;
  }
`;

type DayGroup = { key: string; day: string; items: FeedItem[] };

/**
 * A sticky day tag sits below the top of its group while it floats, and also
 * once its group has scrolled past (pushed to the group's bottom).
 */
const isFloating = (tag: HTMLElement) =>
  tag.getBoundingClientRect().top >
  (tag.parentElement?.getBoundingClientRect().top ?? 0) + 0.5;

const kindOf = ({ entry }: FeedItem): FeedItemNext => {
  if (entry.kind === 'event') return 'event';
  return entry.role === 'agent' ? 'reply' : 'user';
};

/** Runs of same-day items: each day's sticky tag is bounded by its own group. */
const groupByDay = (items: FeedItem[]): DayGroup[] => {
  const groups: DayGroup[] = [];
  const seenDays = new Map<string, number>();
  items.forEach((item) => {
    const day = formatFeedDay(item.entry.ts);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.day === day) {
      lastGroup.items.push(item);
      return;
    }
    // Keyed by day, not by first item, so prepending older entries of the same
    // day does not remount the group.
    const repeats = seenDays.get(day) ?? 0;
    seenDays.set(day, repeats + 1);
    groups.push({
      key: repeats === 0 ? day : `${day}-${repeats}`,
      day,
      items: [item],
    });
  });
  return groups;
};

type DayItemsProps = {
  items: FeedItem[];
  onRetry: (clientId: string) => void;
  onDismiss: (clientId: string) => void;
};

/**
 * The connector joins a day's first event or reply to its last one, and passes
 * the user messages in between.
 */
const DayItems = ({ items, onRetry, onDismiss }: DayItemsProps) => {
  const kinds = items.map(kindOf);
  const isAgentSide = kinds.map((kind) => kind !== 'user');
  const first = isAgentSide.indexOf(true);
  const last = isAgentSide.lastIndexOf(true);

  return items.map((item, index) => (
    <FeedItemView
      key={item.key}
      item={item}
      next={kinds[index + 1]}
      hasConnector={index >= first && index < last}
      onRetry={onRetry}
      onDismiss={onDismiss}
    />
  ));
};

type FeedProps = {
  items: FeedItem[];
  isLoading: boolean;
  isError: boolean;
  /** Polling for newer entries failed, so the feed may be behind. */
  isPollError: boolean;
  hasOlder: boolean;
  isFetchingOlder: boolean;
  /** The last attempt to load older entries failed. */
  isFetchOlderError: boolean;
  fetchOlder: () => void;
  /** Shown instead of the feed when it has nothing to show. */
  emptyState: ReactNode;
  onRetry: (clientId: string) => void;
  onDismiss: (clientId: string) => void;
  /** The loader row follows and spaces the feed's end, so the feed adds none. */
  hasLoaderRow: boolean;
};

/**
 * The agent's events and the conversation, by day. Older entries load as the
 * user scrolls up; new ones keep the view pinned to the latest while the user
 * is already there.
 */
export const Feed = ({
  items,
  isLoading,
  isError,
  isPollError,
  hasOlder,
  isFetchingOlder,
  isFetchOlderError,
  fetchOlder,
  emptyState,
  onRetry,
  onDismiss,
  hasLoaderRow,
}: FeedProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const previousRef = useRef<{ firstKey?: string; scrollHeight: number }>({
    scrollHeight: 0,
  });
  const [isJumpVisible, setIsJumpVisible] = useState(false);
  const [floatingDayKey, setFloatingDayKey] = useState<string>();

  const scrollToLatest = () => {
    const element = scrollRef.current;
    element?.scrollTo?.({ top: element.scrollHeight, behavior: 'smooth' });
  };

  const firstKey = items[0]?.key;

  // Keep the reader's place when older entries are prepended, and follow new
  // entries only when already at the latest.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const previous = previousRef.current;
    const isOlderPrepended =
      previous.firstKey !== undefined &&
      firstKey !== previous.firstKey &&
      items.some(({ key }) => key === previous.firstKey);
    if (isOlderPrepended) {
      element.scrollTop += element.scrollHeight - previous.scrollHeight;
    } else if (isAtBottomRef.current || firstKey !== previous.firstKey) {
      element.scrollTop = element.scrollHeight;
    }
    previousRef.current = { firstKey, scrollHeight: element.scrollHeight };
  }, [items, firstKey]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    isAtBottomRef.current = distanceFromBottom <= EDGE_THRESHOLD;
    setIsJumpVisible(!isAtBottomRef.current);
    // Only the last tag off its group's top is the one stuck at the top.
    const floatingTag = Array.from(
      element.querySelectorAll<HTMLElement>('[data-day-key]'),
    )
      .filter(isFloating)
      .pop();
    setFloatingDayKey(floatingTag?.dataset.dayKey);
    const canFetchOlder = hasOlder && !isFetchingOlder && !isFetchOlderError;
    if (element.scrollTop <= EDGE_THRESHOLD && canFetchOlder) fetchOlder();
  };

  // Nothing to scroll means scrolling up never loads more: a short first page,
  // or Messages only hiding every loaded entry while older ones may hold some.
  useEffect(() => {
    if (!hasOlder || isFetchingOlder || isFetchOlderError) return;
    const element = scrollRef.current;
    if (!element || element.scrollHeight <= element.clientHeight) fetchOlder();
  }, [items, hasOlder, isFetchingOlder, isFetchOlderError, fetchOlder]);

  const pollError = isPollError && (
    <Text className="text-sm text-neutral-tertiary text-center">
      {CHAT_COPY.feedError}
    </Text>
  );

  const olderError = (
    <Flex justify="center" align="center" gap={8}>
      <Text className="text-sm text-neutral-tertiary">
        {CHAT_COPY.olderError}
      </Text>
      <Button size="small" onClick={() => fetchOlder()}>
        {CHAT_COPY.tryAgain}
      </Button>
    </Flex>
  );

  if (isLoading) {
    return (
      <Flex flex={1} justify="center" align="center">
        <LoadingSpinner />
      </Flex>
    );
  }

  if (isError && items.length === 0) {
    return (
      <Flex flex={1} justify="center" align="center">
        <Text className="text-neutral-tertiary">{CHAT_COPY.feedError}</Text>
      </Flex>
    );
  }

  if (items.length === 0) {
    if (isFetchOlderError && !isFetchingOlder) {
      return (
        <Flex flex={1} justify="center" align="center">
          {olderError}
        </Flex>
      );
    }
    if (hasOlder) {
      return (
        <Flex flex={1} justify="center" align="center">
          <LoadingSpinner />
        </Flex>
      );
    }
    return (
      <EmptyStateArea vertical flex={1} justify="center">
        {emptyState}
        {pollError}
      </EmptyStateArea>
    );
  }

  return (
    <FeedContainer>
      <ScrollArea
        ref={scrollRef}
        onScroll={handleScroll}
        $hasLoaderRow={hasLoaderRow}
        data-testid="feed"
      >
        <Flex vertical gap={24}>
          {isFetchingOlder && (
            <Flex justify="center" className="py-2">
              <LoadingSpinner size={16} />
            </Flex>
          )}
          {isFetchOlderError && !isFetchingOlder && olderError}
          {groupByDay(items).map((group) => (
            <Flex key={group.key} vertical gap={24}>
              <DayTag
                data-day-key={group.key}
                $isFloating={group.key === floatingDayKey}
              >
                {group.day}
              </DayTag>
              {/* Items space themselves, so the connectors can run through the gaps. */}
              <Flex vertical>
                <DayItems
                  items={group.items}
                  onRetry={onRetry}
                  onDismiss={onDismiss}
                />
              </Flex>
            </Flex>
          ))}
          {pollError}
        </Flex>
      </ScrollArea>
      {isJumpVisible && (
        <JumpToLatestButton
          icon={<TbChevronDown size={20} />}
          aria-label="Jump to latest"
          onClick={scrollToLatest}
        />
      )}
    </FeedContainer>
  );
};
