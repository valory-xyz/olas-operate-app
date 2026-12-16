import { Button, Flex, Popover, Typography } from 'antd';
import { isNil } from 'lodash';
import { useState } from 'react';
import { TbAdjustmentsHorizontal } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR, CONNECT_HARNESS_LABELS, POPOVER_BODY_STYLE } from '@/constants';
import { useConnectSettings } from '@/hooks';

import { CHAT_COPY } from './constants';

const { Text } = Typography;

const SettingsContent = styled(Flex)`
  width: 400px;
`;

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
  isAgentReachable: boolean;
  openProfile: () => void;
};

export const ConnectSettingsButton = ({
  isAgentReachable,
  openProfile,
}: ConnectSettingsButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { data, isFetching, refetch } = useConnectSettings(isAgentReachable);

  // A read from before the agent became unreachable is no longer current.
  const settings =
    isAgentReachable && data?.reachable && data.ok ? data : undefined;
  const toolLabel = settings?.harness
    ? CONNECT_HARNESS_LABELS[settings.harness]
    : undefined;
  const minutesPerRun = settings?.minutesPerRun;
  const hasValues = Boolean(toolLabel) || !isNil(minutesPerRun);
  // Any read in flight, a re-read after a failed one included.
  const status =
    isAgentReachable && isFetching
      ? CHAT_COPY.settingsLoading
      : CHAT_COPY.settingsUnavailable;

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open && isAgentReachable) refetch();
  };

  const content = (
    <SettingsContent vertical gap={8}>
      <Text strong className="text-lg">
        {CHAT_COPY.agentSettings}
      </Text>
      {hasValues ? (
        <Flex vertical>
          {!isNil(minutesPerRun) && (
            <SettingRow justify="space-between">
              <Text className="text-neutral-secondary">
                {CHAT_COPY.minutesPerRun}
              </Text>
              <Text>{CHAT_COPY.minutes(minutesPerRun)}</Text>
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
        // A read that succeeded with nothing Pearl can show leaves just the link.
        !settings && <Text className="text-neutral-tertiary">{status}</Text>
      )}
      <Flex justify="flex-end">
        <Button
          type="link"
          size="small"
          className="btn-text-link"
          onClick={() => {
            setIsOpen(false);
            openProfile();
          }}
        >
          {CHAT_COPY.changeInProfile}
        </Button>
      </Flex>
    </SettingsContent>
  );

  return (
    <Popover
      open={isOpen}
      onOpenChange={handleOpenChange}
      trigger="click"
      placement="topRight"
      arrow={false}
      styles={{ body: POPOVER_BODY_STYLE }}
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
