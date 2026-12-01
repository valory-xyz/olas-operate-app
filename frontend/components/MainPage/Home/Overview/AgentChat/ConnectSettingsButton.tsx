import { Button, Flex, Popover, Typography } from 'antd';
import { isNil } from 'lodash';
import { useState } from 'react';
import { TbAdjustmentsHorizontal } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR } from '@/constants';
import { CONNECT_HARNESS_LABELS } from '@/constants/connect';
import { useConnectSettings } from '@/hooks';

import { CHAT_COPY } from './constants';

const { Text } = Typography;

const POPOVER_WIDTH = 400;

const SettingRow = styled(Flex)`
  padding: 8px 12px;
  border-radius: 8px;

  &:nth-child(even) {
    background: ${COLOR.GRAY_1};
  }
`;

const ToolButton = styled(Button)`
  color: ${COLOR.TEXT_NEUTRAL_SECONDARY};
  background: ${COLOR.GRAY_1};
`;

type ConnectSettingsButtonProps = {
  /** Whether Connect's server answers, so its settings can be read. */
  isAgentReachable: boolean;
  openProfile: () => void;
};

/**
 * Names Connect's coding tool in the chat input and opens a read-only view of
 * its settings. Both are changed on Profile, never here.
 */
export const ConnectSettingsButton = ({
  isAgentReachable,
  openProfile,
}: ConnectSettingsButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { data, isError, refetch } = useConnectSettings(isAgentReachable);

  const settings = data?.reachable && data.ok ? data : undefined;
  const toolLabel = settings?.harness
    ? CONNECT_HARNESS_LABELS[settings.harness]
    : undefined;
  const hasValues = Boolean(toolLabel) || !isNil(settings?.minutesPerRun);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    // Pick up a change made on Profile or in the chat since the last read.
    if (open && isAgentReachable) refetch();
  };

  const content = (
    <Flex vertical gap={8} style={{ width: POPOVER_WIDTH }}>
      <Text strong className="text-lg">
        {CHAT_COPY.agentSettings}
      </Text>
      {hasValues ? (
        <Flex vertical>
          {!isNil(settings?.minutesPerRun) && (
            <SettingRow justify="space-between">
              <Text className="text-neutral-secondary">
                {CHAT_COPY.minutesPerRun}
              </Text>
              <Text>{CHAT_COPY.minutes(settings.minutesPerRun)}</Text>
            </SettingRow>
          )}
          {toolLabel && (
            <SettingRow justify="space-between">
              <Text className="text-neutral-secondary">
                {CHAT_COPY.codingTool}
              </Text>
              <Text>{toolLabel}</Text>
            </SettingRow>
          )}
        </Flex>
      ) : (
        (isError || data) && (
          <Text className="text-neutral-tertiary">
            {CHAT_COPY.settingsUnavailable}
          </Text>
        )
      )}
      <Flex justify="flex-end">
        <Button
          type="link"
          size="small"
          className="p-0"
          onClick={() => {
            setIsOpen(false);
            openProfile();
          }}
        >
          {CHAT_COPY.changeInProfile}
        </Button>
      </Flex>
    </Flex>
  );

  return (
    <Popover
      open={isOpen}
      onOpenChange={handleOpenChange}
      trigger="click"
      placement="topRight"
      content={content}
    >
      <ToolButton
        type="text"
        size="small"
        icon={<TbAdjustmentsHorizontal />}
        aria-label={CHAT_COPY.agentSettings}
      >
        {toolLabel ?? CHAT_COPY.agentSettings}
      </ToolButton>
    </Popover>
  );
};
