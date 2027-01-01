import { Button, ButtonProps, Popover, Typography } from 'antd';
import { useState } from 'react';

import { POPOVER_BODY_STYLE } from '@/constants';
import { BalanceStatus } from '@/hooks';

const { Text } = Typography;

export type BalanceGuard = {
  balance: BalanceStatus;
  action: 'withdraw' | 'fund_agent';
};

const getExplanation = ({ balance, action }: BalanceGuard) => {
  const { status, chainName } = balance;
  const separator = action === 'withdraw' ? '\n' : ' ';
  const sentences =
    status === 'never_read'
      ? [
          `Pearl couldn’t load your ${chainName} balances.`,
          `You can ${action === 'withdraw' ? 'withdraw' : 'continue'} as soon as they load.`,
        ]
      : [
          `Pearl is updating your ${chainName} balances.`,
          'You can continue once the update is done.',
        ];
  return sentences.join(separator);
};

type BalanceGuardedButtonProps = Omit<ButtonProps, 'onClick'> & {
  guard: BalanceGuard;
  onClick: () => void;
  placement?: 'top' | 'bottom';
};

/** A button that explains why it can't go on while the balance is unknown or old. */
export const BalanceGuardedButton = ({
  guard,
  onClick,
  placement = 'top',
  ...buttonProps
}: BalanceGuardedButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const isBlocked = guard.balance.status !== 'fresh';

  return (
    <Popover
      arrow={false}
      trigger="click"
      placement={placement}
      open={isBlocked && isOpen}
      onOpenChange={(open) => setIsOpen(isBlocked && open)}
      styles={{
        root: { maxWidth: 400 },
        body: { ...POPOVER_BODY_STYLE, padding: '12px 16px' },
      }}
      content={
        <Text
          className="text-sm text-neutral-secondary"
          style={{ whiteSpace: 'pre-line' }}
        >
          {getExplanation(guard)}
        </Text>
      }
    >
      <Button {...buttonProps} onClick={isBlocked ? undefined : onClick} />
    </Popover>
  );
};
