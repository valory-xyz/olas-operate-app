import { Button, Flex, Modal, Typography } from 'antd';
import { compact, uniq } from 'lodash';
import { ReactNode } from 'react';

import { BalanceGuard, BalanceGuardedButton } from '@/components/BalanceStatus';
import {
  LoadingOutlined,
  SuccessOutlined,
  WarningOutlined,
} from '@/components/custom-icons';
import { InsufficientSignerGasModal } from '@/components/ui';
import { InsufficientSignerGasCase } from '@/components/ui/InsufficientSignerGasModal';
import { COLOR, UNICODE_SYMBOLS } from '@/constants';
import { InsufficientGasErrorBody } from '@/constants/errors';
import { useSupportModal } from '@/context/SupportModalProvider';
import { MoneyAction, useInsufficientGasModal } from '@/hooks';
import { TransferOutcome } from '@/types';

import { TransferRows } from './TransferRows';
import { getTransactionUrl, getTransferRows } from './utils';

const { Link, Text, Title } = Typography;

const ContactSupportButton = () => {
  const { toggleSupportModal } = useSupportModal();
  return (
    <Button onClick={() => toggleSupportModal()} block>
      Contact Support
    </Button>
  );
};

type WindowContentProps = {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
};

const WindowContent = ({
  icon,
  title,
  description,
  children,
}: WindowContentProps) => (
  <Flex gap={32} vertical>
    <Flex align="center" justify="center">
      {icon}
    </Flex>
    <Flex gap={12} vertical className="text-center">
      <Title level={5} className="m-0">
        {title}
      </Title>
      <Text type="secondary">{description}</Text>
    </Flex>
    {children}
  </Flex>
);

type WindowButton = { label: string; onClick?: () => void };

type MoneyActionWindowProps = {
  action: MoneyAction;
  subject: 'Withdrawal' | 'Transfer';
  inProgress: { title: string; description: string; padding?: string };
  sent: {
    description: string;
    button?: WindowButton;
    hasTransactionLinks?: boolean;
  };
  unknownButton: WindowButton;
  onTryAgain: () => void;
  /** Try Again waits until this balance is known and current. */
  balanceGuard?: BalanceGuard;
  gasCase: InsufficientSignerGasCase;
  onFundGas: (gasError: InsufficientGasErrorBody) => void;
  /** Runs after any way of closing the window, once its result is cleared. */
  onClose?: (outcome: TransferOutcome) => void;
};

/** The one window of every money screen: in progress, then what really happened. */
export const MoneyActionWindow = ({
  action,
  subject,
  inProgress,
  sent,
  unknownButton,
  onTryAgain,
  balanceGuard,
  gasCase,
  onFundGas,
  onClose,
}: MoneyActionWindowProps) => {
  const { state, request, reset } = action;
  const result = 'result' in state ? state.result : null;

  const handleClose = () => {
    if (!result) return;
    reset();
    onClose?.(result.outcome);
  };

  const closeThen = (onClick?: () => void) => () => {
    handleClose();
    onClick?.();
  };

  const gasModalProps = useInsufficientGasModal({
    isError: state.step === 'not_sent',
    error: result,
    caseType: gasCase,
    onFund: onFundGas,
    onClose: handleClose,
  });

  if (state.step === 'idle') return null;
  if (gasModalProps) return <InsufficientSignerGasModal {...gasModalProps} />;

  const lowerSubject = subject.toLowerCase();

  return (
    <Modal
      open
      centered
      width={460}
      title={null}
      footer={null}
      closable={!!result}
      keyboard={!!result}
      maskClosable={!!result}
      onCancel={handleClose}
      styles={{ content: { padding: (!result && inProgress.padding) || 32 } }}
    >
      {state.step === 'in_progress' && (
        <WindowContent
          icon={<LoadingOutlined />}
          title={inProgress.title}
          description={inProgress.description}
        />
      )}

      {state.step === 'sent' && (
        <WindowContent
          icon={<SuccessOutlined />}
          title={`${subject} Complete!`}
          description={sent.description}
        >
          {sent.hasTransactionLinks && (
            <Flex gap={12} vertical className="text-center">
              {uniq(compact(state.result.transfers.map(getTransactionUrl))).map(
                (url) => (
                  <Link key={url} href={url} target="_blank" rel="noreferrer">
                    Review transaction {UNICODE_SYMBOLS.EXTERNAL_LINK}
                  </Link>
                ),
              )}
            </Flex>
          )}
          <Button
            type="primary"
            block
            onClick={closeThen(sent.button?.onClick)}
          >
            {sent.button?.label ?? 'Close'}
          </Button>
        </WindowContent>
      )}

      {state.step === 'not_sent' && (
        <WindowContent
          icon={<WarningOutlined />}
          title={`${subject} Failed`}
          description={`Something went wrong with your ${lowerSubject}. Please try again or contact Valory support.`}
        >
          <Flex gap={12} vertical>
            {balanceGuard ? (
              <BalanceGuardedButton
                guard={balanceGuard}
                onClick={onTryAgain}
                type="primary"
                block
              >
                Try Again
              </BalanceGuardedButton>
            ) : (
              <Button onClick={onTryAgain} type="primary" block>
                Try Again
              </Button>
            )}
            <ContactSupportButton />
          </Flex>
        </WindowContent>
      )}

      {state.step === 'unknown' && (
        <WindowContent
          icon={<WarningOutlined color={COLOR.ICON_COLOR.AMBER} />}
          title={`Couldn’t Confirm ${subject}`}
          description="Some or all of these funds may have been sent. Check your balances before you try again."
        >
          <TransferRows
            rows={getTransferRows(state.result, request?.requested ?? [])}
          />
          <Flex gap={12} vertical>
            <Button
              onClick={closeThen(unknownButton.onClick)}
              type="primary"
              block
            >
              {unknownButton.label}
            </Button>
            <ContactSupportButton />
          </Flex>
        </WindowContent>
      )}
    </Modal>
  );
};
