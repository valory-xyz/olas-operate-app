import { Button, Flex, Typography } from 'antd';
import { compact, uniq } from 'lodash';
import { ReactNode } from 'react';

import { BalanceGuard, BalanceGuardedButton } from '@/components/BalanceStatus';
import {
  LoadingOutlined,
  SuccessOutlined,
  WarningOutlined,
} from '@/components/custom-icons';
import { InsufficientSignerGasModal, Modal } from '@/components/ui';
import { InsufficientSignerGasCase } from '@/components/ui/InsufficientSignerGasModal';
import { MEDIUM_MODAL_PADDING } from '@/components/ui/Modal';
import { COLOR, UNICODE_SYMBOLS } from '@/constants';
import { InsufficientGasErrorBody } from '@/constants/errors';
import { useSupportModal } from '@/context/SupportModalProvider';
import {
  MoneyAction,
  MoneyActionState,
  useInsufficientGasModal,
} from '@/hooks';
import { TransferOutcome } from '@/types';

import { TransferRows } from './TransferRows';
import { getTransactionUrl, getTransferRows } from './utils';

const { Link } = Typography;

const ContactSupportButton = () => {
  const { toggleSupportModal } = useSupportModal();
  return (
    <Button onClick={() => toggleSupportModal()} block>
      Contact Support
    </Button>
  );
};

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
  const transactionUrls = sent.hasTransactionLinks
    ? uniq(compact(result?.transfers.map(getTransactionUrl)))
    : [];

  const content: Record<
    Exclude<MoneyActionState['step'], 'idle'>,
    { header: ReactNode; title: string; description: string; body?: ReactNode }
  > = {
    in_progress: { header: <LoadingOutlined />, ...inProgress },
    sent: {
      header: <SuccessOutlined />,
      title: `${subject} Complete!`,
      description: sent.description,
      body: (
        <>
          {transactionUrls.length > 0 && (
            <Flex gap={12} vertical className="text-center">
              {transactionUrls.map((url) => (
                <Link key={url} href={url} target="_blank" rel="noreferrer">
                  Review transaction {UNICODE_SYMBOLS.EXTERNAL_LINK}
                </Link>
              ))}
            </Flex>
          )}
          <Button
            type="primary"
            block
            onClick={closeThen(sent.button?.onClick)}
          >
            {sent.button?.label ?? 'Close'}
          </Button>
        </>
      ),
    },
    not_sent: {
      header: <WarningOutlined />,
      title: `${subject} Failed`,
      description: `Something went wrong with your ${lowerSubject}. Please try again or contact Valory support.`,
      body: (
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
      ),
    },
    unknown: {
      header: <WarningOutlined color={COLOR.ICON_COLOR.AMBER} />,
      title: `Couldn’t Confirm ${subject}`,
      description:
        'Some or all of these funds may have been sent. Check your balances before you try again.',
      body: (
        <>
          {result && (
            <TransferRows
              rows={getTransferRows(result, request?.requested ?? [])}
            />
          )}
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
        </>
      ),
    },
  };
  const { header, title, description, body } = content[state.step];

  return (
    <Modal
      header={header}
      title={title}
      description={description}
      action={
        body && (
          <Flex gap={32} vertical className="mt-32 w-full">
            {body}
          </Flex>
        )
      }
      closable={!!result}
      keyboard={!!result}
      maskClosable={!!result}
      onCancel={handleClose}
      styles={{
        content: {
          padding: (!result && inProgress.padding) || MEDIUM_MODAL_PADDING,
        },
      }}
    />
  );
};
