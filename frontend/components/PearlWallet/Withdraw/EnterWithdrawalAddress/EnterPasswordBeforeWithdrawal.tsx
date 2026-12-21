import { Button, Flex, Input, Typography } from 'antd';
import { useCallback } from 'react';

import { Alert } from '@/components/ui';
import { INCORRECT_PASSWORD_MESSAGE } from '@/constants/errors';
import { usePasswordLimiter, useValidatePassword } from '@/hooks';

const { Text } = Typography;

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
  onPasswordChange: (value: string) => void;
  isSubmitDisabled?: boolean;
  onWithdrawalFunds: () => void;
  onCancel: () => void;
};

export const EnterPasswordBeforeWithdrawal = ({
  password,
  onPasswordChange,
  isSubmitDisabled,
  onWithdrawalFunds,
  onCancel,
}: EnterPasswordBeforeWithdrawalProps) => {
  const { isLoading, lastCheck, validatePassword } = useValidatePassword();
  const { message: limiterMessage, isBlocked } = usePasswordLimiter();
  const errorMessage =
    limiterMessage ??
    (lastCheck === 'invalid' || lastCheck === 'failed'
      ? INCORRECT_PASSWORD_MESSAGE
      : null);

  const handleBeforeWithdrawFunds = useCallback(async () => {
    const isValid = await validatePassword(password);
    if (!isValid) return;

    onWithdrawalFunds();
  }, [onWithdrawalFunds, password, validatePassword]);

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
        <Button
          disabled={isSubmitDisabled || isBlocked}
          loading={isLoading}
          onClick={handleBeforeWithdrawFunds}
          type="primary"
        >
          Withdraw Funds
        </Button>
      </Flex>
    </Flex>
  );
};
