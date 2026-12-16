import { Button, Flex, Input, Popover, Typography } from 'antd';
import { KeyboardEvent, ReactNode } from 'react';
import { LuMessageCircleMore } from 'react-icons/lu';
import { TbArrowUp, TbX } from 'react-icons/tb';
import styled, { css } from 'styled-components';

import { COLOR, POPOVER_BODY_STYLE } from '@/constants';

import { CHAT_COPY } from './constants';

const { Text } = Typography;

const InputBox = styled(Flex)<{ $hasText: boolean }>`
  && {
    margin: 0 4px 4px;
    padding: 8px;
  }

  border-radius: 12px;
  border: 1px solid
    ${({ $hasText }) =>
      $hasText ? COLOR.BORDER_COLOR.NEUTRAL.DEFAULT : COLOR.GRAY_3};
  background: ${COLOR.BACKGROUND};

  &:focus-within {
    border-color: ${COLOR.BORDER_COLOR.BRAND.ACTIVE};
  }

  && textarea.ant-input {
    /* Outranks the app-wide !important textarea padding. */
    padding: 4px 12px 0 8px !important;
    font-size: 14px;
    line-height: 20px;
    background: transparent;
  }
`;

const InputBar = styled(Flex)`
  && {
    padding-left: 4px;
  }
`;

// Off takes the app's ghost button states; antd's state selectors need the repeated class.
const MessagesOnlyToggle = styled(Button)<{ $isOn: boolean }>`
  && {
    padding: 0 8px;
    border-radius: 10px;
  }

  ${({ $isOn }) =>
    $isOn &&
    css`
      &&&& {
        color: ${COLOR.PURPLE};
      }

      &&&&:not(:disabled):not(.ant-btn-disabled):hover {
        color: ${COLOR.PURPLE};
        background: ${COLOR.PURPLE_LIGHT_4};
        box-shadow: none;
      }
    `}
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
    <InputBox vertical gap={8} $hasText={text.length > 0}>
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
      <InputBar justify="space-between" align="center">
        <MessagesOnlyToggle
          type="text"
          size="small"
          $isOn={isMessagesOnly}
          icon={<LuMessageCircleMore size={16} />}
          aria-pressed={isMessagesOnly}
          onClick={() => onMessagesOnlyChange(!isMessagesOnly)}
        >
          {CHAT_COPY.messagesOnly}
          {isMessagesOnly && <TbX size={12} />}
        </MessagesOnlyToggle>
        <Flex align="center" gap={8}>
          {extraAction}
          <Popover
            open={isBusyNoticeOpen}
            placement="topRight"
            arrow={false}
            styles={{ body: POPOVER_BODY_STYLE }}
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
      </InputBar>
    </InputBox>
  );
};
