import { Button, Flex, Typography } from 'antd';

import { Alert } from '@/components/ui';
import { CLAUDE_CODE_CLI_INSTALL_URL } from '@/constants';
import { useConnectSession } from '@/hooks';
import { ConnectSessionErrorKind } from '@/types';

const { Text } = Typography;

const RETRY_ALERT_COPY: Record<
  Exclude<ConnectSessionErrorKind, 'not-installed' | 'launch-failed'>,
  string
> = {
  'ocb-install-failed': "Pearl couldn't set up OCB on this machine.",
  'ocb-install-pending': 'OCB is still being set up. Retry in a minute.',
  'ocb-launch-failed': "Pearl couldn't launch an OCB session.",
  'unknown-tool-failed': "Pearl couldn't open your coding tool.",
};

// Built the same way as AgentRunningAlert — centered info alert, default icon,
// copy at text-sm.
const SessionInfoAlert = ({ message }: { message: string }) => (
  <Alert
    showIcon
    centered
    className="mt-16"
    type="info"
    message={<Text className="text-sm">{message}</Text>}
  />
);

export const ConnectSessionAlert = () => {
  const {
    showAlert,
    showStartInfo,
    errorKind,
    errorMessage,
    isLaunching,
    retry,
    dismiss,
  } = useConnectSession();

  if (showStartInfo) {
    return (
      <SessionInfoAlert message="Start agent to initiate a Claude Code session with Connect capabilities." />
    );
  }

  // While the agent runs, the AgentActivity strip carries the "start a new
  // session from the agent profile" notice — never duplicated here.
  if (!showAlert) return null;

  if (errorKind === 'not-installed') {
    return (
      <Alert
        wide
        showIcon
        closable
        onClose={dismiss}
        className="mt-16"
        type="error"
        message={
          <>
            <Flex vertical gap={4}>
              <Text className="text-sm font-weight-500">
                Claude isn&apos;t installed on this machine.
              </Text>
              <Text className="text-sm">
                {/* Prefer the server's message — it explains which case this is
                    (no Claude vs. the wrong harness selected). */}
                {errorMessage ??
                  'Connect works with the Claude Code CLI or Codex. Install one, then start the agent again.'}
              </Text>
            </Flex>
            <Button
              size="small"
              className="mt-8"
              href={CLAUDE_CODE_CLI_INSTALL_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Download Claude
            </Button>
          </>
        }
      />
    );
  }

  const kindCopy =
    errorKind && errorKind !== 'launch-failed'
      ? RETRY_ALERT_COPY[errorKind]
      : undefined;
  // Pearl can't name the tool, so Connect's own words are all that explain it.
  const copy =
    errorKind === 'unknown-tool-failed'
      ? (errorMessage ?? kindCopy)
      : (kindCopy ?? errorMessage);

  return (
    <Alert
      showIcon
      closable
      onClose={dismiss}
      className="mt-16"
      type="error"
      message={
        <Flex justify="space-between" gap={4}>
          <Text className="text-sm">
            {copy ?? "Pearl couldn't launch Claude Code session."}
          </Text>
          <Button
            size="small"
            className="mr-6"
            onClick={retry}
            loading={isLaunching}
          >
            Retry
          </Button>
        </Flex>
      }
    />
  );
};
