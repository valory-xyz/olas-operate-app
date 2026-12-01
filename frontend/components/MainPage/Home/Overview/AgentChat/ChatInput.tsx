import { Button, Flex, Input, Popover, Typography } from 'antd';
import { KeyboardEvent, ReactNode } from 'react';
import { LuMessageCircleMore } from 'react-icons/lu';
import { TbArrowUp, TbX } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR } from '@/constants';

import { CHAT_COPY } from './constants';

const { Text } = Typography;

const InputBox = styled(Flex)<{ $isDisabled: boolean }>`
  margin: 0 4px 4px;
  padding: 12px 8px 8px 16px;
  border-radius: 12px;
  border: 1px solid ${COLOR.BORDER_GRAY};
  background: ${COLOR.BACKGROUND};
  opacity: ${({ $isDisabled }) => ($isDisabled ? 0.6 : 1)};

  &:focus-within {
    border-color: ${COLOR.PURPLE_2};
  }

  textarea.ant-input {
    padding: 0;
    background: transparent;
  }
`;

const MessagesOnlyToggle = styled(Button)<{ $isOn: boolean }>`
  padding: 0 8px;
  color: ${({ $isOn }) => ($isOn ? COLOR.PURPLE : COLOR.TEXT_NEUTRAL_TERTIARY)};
  background: ${({ $isOn }) => ($isOn ? COLOR.PURPLE_LIGHT_3 : 'transparent')};
`;

const PopoverContent = styled(Flex)`
  max-width: 280px;
`;

/**
 * Whether the input accepts a message, and if not, whether the agent is still
 * starting (which picks the placeholder that says why).
 */
export type ChatAvailability = 'ready' | 'starting' | 'unavailable';

type ChatInputProps = {
  text: string;
  onTextChange: (text: string) => void;
  onSend: () => boolean;
  availability: ChatAvailability;
  isMessagesOnly: boolean;
  onMessagesOnlyChange: (isOn: boolean) => void;
  isBusyNoticeOpen: boolean;
  onBusyNoticeClose: () => void;
  /** Shown before the send button, e.g. Connect's settings button. */
  extraAction?: ReactNode;
};

export const ChatInput = ({
  text,
  onTextChange,
  onSend,
  availability,
  isMessagesOnly,
  onMessagesOnlyChange,
  isBusyNoticeOpen,
  onBusyNoticeClose,
  extraAction,
}: ChatInputProps) => {
  const canSend = availability === 'ready';
  const canSubmit = canSend && text.trim().length > 0;

  const send = () => {
    if (!canSubmit) return;
    const wasQueued = onSend();
    if (wasQueued) onTextChange('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    // Enter that confirms an IME composition must not send.
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <InputBox vertical gap={12} $isDisabled={!canSend}>
      <Input.TextArea
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          availability === 'starting'
            ? CHAT_COPY.startingPlaceholder
            : CHAT_COPY.placeholder
        }
        autoSize={{ minRows: 1, maxRows: 4 }}
        variant="borderless"
        disabled={!canSend}
        aria-label="Message"
      />
      <Flex justify="space-between" align="center">
        <MessagesOnlyToggle
          type="text"
          size="small"
          $isOn={isMessagesOnly}
          icon={<LuMessageCircleMore />}
          aria-pressed={isMessagesOnly}
          onClick={() => onMessagesOnlyChange(!isMessagesOnly)}
        >
          {CHAT_COPY.messagesOnly}
          {isMessagesOnly && <TbX />}
        </MessagesOnlyToggle>
        <Flex align="center" gap={8}>
          {extraAction}
          <Popover
            open={isBusyNoticeOpen}
            placement="topRight"
            onOpenChange={(isOpen) => {
              if (!isOpen) onBusyNoticeClose();
            }}
            content={
              <PopoverContent>
                <Text>{CHAT_COPY.busy}</Text>
              </PopoverContent>
            }
          >
            <Button
              type="primary"
              size="small"
              icon={<TbArrowUp />}
              aria-label="Send"
              disabled={!canSubmit}
              onClick={send}
            />
          </Popover>
        </Flex>
      </Flex>
    </InputBox>
  );
};
