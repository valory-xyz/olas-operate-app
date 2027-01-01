import { Button, Flex, Input, Typography } from 'antd';
import { useCallback } from 'react';
import { useIsMounted } from 'usehooks-ts';

import { BalanceGuard, BalanceGuardedButton } from '@/components/BalanceStatus';
import { Alert } from '@/components/ui';
import { INCORRECT_PASSWORD_MESSAGE } from '@/constants/errors';
import { usePasswordLimiter, useValidatePassword } from '@/hooks';

const { Text } = Typography;

const CHECK_FAILED_MESSAGE =
  "Couldn't check your password. Nothing was sent. Try again.";

const PasswordLabel = () => (
  <Text className="text-sm text-neutral-secondary">
    Enter password{' '}
    <Text type="danger" className="text-sm">
      *
    </Text>
  </Text>
);

type EnterPasswordBeforeWithdrawalProps = {
  password: string;
  balanceGuard: BalanceGuard;
  onPasswordChange: (value: string) => void;
  onWithdrawalFunds: () => void;
  onCancel: () => void;
};

export const EnterPasswordBeforeWithdrawal = ({
  password,
  balanceGuard,
  onPasswordChange,
  onWithdrawalFunds,
  onCancel,
}: EnterPasswordBeforeWithdrawalProps) => {
  const { isLoading, lastCheck, validatePassword } = useValidatePassword();
  const { message: limiterMessage, isBlocked } = usePasswordLimiter();
  const errorMessage =
    limiterMessage ??
    (lastCheck === 'invalid'
      ? INCORRECT_PASSWORD_MESSAGE
      : lastCheck === 'failed'
        ? CHECK_FAILED_MESSAGE
        : null);
  // Cancel unmounts this prompt, and a check that answers later must not send.
  const isMounted = useIsMounted();

  const handleBeforeWithdrawFunds = useCallback(async () => {
    const isValid = await validatePassword(password);
    if (!isValid || !isMounted()) return;

    onWithdrawalFunds();
  }, [isMounted, onWithdrawalFunds, password, validatePassword]);

  return (
    <Flex vertical gap={24}>
      {errorMessage && <Alert message={errorMessage} type="error" showIcon />}

      <Flex gap={24} vertical>
        <Flex vertical gap={4}>
          <PasswordLabel />
          <Input.Password
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Enter your password"
            className="text-base"
          />
        </Flex>
      </Flex>

      <Flex gap={12} justify="end">
        <Button onClick={onCancel}>Cancel</Button>
        <BalanceGuardedButton
          guard={balanceGuard}
          disabled={!password || isBlocked}
          loading={isLoading}
          onClick={handleBeforeWithdrawFunds}
          type="primary"
        >
          Withdraw Funds
        </BalanceGuardedButton>
      </Flex>
    </Flex>
  );
};
