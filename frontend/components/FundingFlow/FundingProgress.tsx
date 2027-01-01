import { Flex, Typography } from 'antd';
import { isNil } from 'lodash';
import {
  TbArrowUpRight,
  TbCheck,
  TbSquareRoundedCheckFilled,
} from 'react-icons/tb';

import { BACKUP_OWNER_ERROR_CODE, COLOR, ERROR_CODE } from '@/constants';
import { FundingRun, FundingRunStep } from '@/types';
import { isBackupWalletRefusalCode } from '@/utils';

import {
  BACKUP_WALLET_CHANGED_DESCRIPTION,
  BACKUP_WALLET_REFUSED_DESCRIPTION,
  FUNDS_SAFE,
  GENERIC_FAILURE,
  NO_VISIBLE_STEP_BANNER,
  PRICE_STOP,
  SLOW_STEP,
  SUCCESS_BANNER,
} from './constants';
import { FailureDetails } from './FailureDetails';
import { PriceStopDetails } from './PriceStopDetails';
import { Banner, CardRow, SlowStepNote } from './styles';
import {
  getCurrentStep,
  getFailedStep,
  getLogSteps,
  getStepText,
} from './utils';

const { Text } = Typography;

/** Local wall-clock time, e.g. "16:45:15". */
const formatStepTime = (unixSeconds: number | null) =>
  isNil(unixSeconds)
    ? ''
    : new Date(unixSeconds * 1000).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

const StatusBanner = ({
  run,
  failureText,
}: {
  run: FundingRun;
  failureText: string | null;
}) => {
  if (run.status === 'COMPLETED') {
    return (
      <Banner tone="success" icon={<TbCheck size={20} />}>
        {SUCCESS_BANNER[run.mode]}
      </Banner>
    );
  }
  if (failureText) return <Banner tone="error">{failureText}</Banner>;
  const currentStep = getCurrentStep(run);
  if (!currentStep && run.status !== 'PROCESSING') return null;
  return (
    <Banner tone="progress">
      <Flex vertical align="center" gap={4}>
        <span>
          {currentStep
            ? getStepText(run, currentStep, 'inProgress')
            : NO_VISIBLE_STEP_BANNER}
        </span>
        {currentStep?.is_slow && (
          <SlowStepNote className="text-xs">{SLOW_STEP}</SlowStepNote>
        )}
      </Flex>
    </Banner>
  );
};

const LogRow = ({ run, step }: { run: FundingRun; step: FundingRunStep }) => (
  <CardRow justify="space-between" align="center" gap={16}>
    <Flex gap={8} align="center">
      <TbSquareRoundedCheckFilled size={24} color={COLOR.SUCCESS} />
      <Text>{getStepText(run, step, 'done')}</Text>
    </Flex>
    <Flex gap={16} align="center">
      <Text className="text-sm text-neutral-tertiary">
        {formatStepTime(step.finished_at)}
      </Text>
      {step.explorer_link && (
        <a
          href={step.explorer_link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm"
        >
          Details <TbArrowUpRight />
        </a>
      )}
    </Flex>
  </CardRow>
);

const getFailureDescription = (run: FundingRun) => {
  const code = run.error?.error_code;
  if (code === BACKUP_OWNER_ERROR_CODE.CHANGED)
    return BACKUP_WALLET_CHANGED_DESCRIPTION;
  if (isBackupWalletRefusalCode(code)) return BACKUP_WALLET_REFUSED_DESCRIPTION;
  if (code === ERROR_CODE.PRICE_ABOVE_SHOWN) return [];
  return FUNDS_SAFE;
};

type FundingProgressProps = {
  run: FundingRun;
  onRetry: () => void;
  isRetrying: boolean;
  /** Gets the current price of a run stopped by its price. Sends nothing. */
  onRefreshPrice: () => Promise<unknown>;
  isRefreshingPrice: boolean;
  onAcceptPrice: (amount: string) => void;
  onCancel?: () => void;
  isCancelling?: boolean;
};

export const FundingProgress = ({
  run,
  onRetry,
  isRetrying,
  onRefreshPrice,
  isRefreshingPrice,
  onAcceptPrice,
  onCancel,
  isCancelling,
}: FundingProgressProps) => {
  const failedStep = getFailedStep(run);
  const logSteps = getLogSteps(run, failedStep);
  // Banner and row share one text; the middleware's message wins over the app's fallback.
  let failureText: string | null = null;
  if (run.status === 'FAILED') {
    failureText =
      run.error?.error_code === ERROR_CODE.PRICE_ABOVE_SHOWN
        ? PRICE_STOP.title
        : run.error?.message ||
          (failedStep
            ? getStepText(run, failedStep, 'failed')
            : GENERIC_FAILURE);
  }
  const failedAt = failedStep
    ? formatStepTime(failedStep.finished_at ?? failedStep.started_at)
    : undefined;

  return (
    <>
      <StatusBanner run={run} failureText={failureText} />
      {failureText && (
        <CardRow>
          {run.price_stop ? (
            <PriceStopDetails
              key={run.error?.step_id}
              priceStop={run.price_stop}
              onRefreshPrice={onRefreshPrice}
              isRefreshingPrice={isRefreshingPrice}
              onAccept={onAcceptPrice}
              isAccepting={isRetrying}
              onCancel={onCancel}
              isCancelling={isCancelling}
              extra={failedAt}
            />
          ) : (
            <FailureDetails
              title={failureText}
              description={getFailureDescription(run)}
              onRetry={onRetry}
              isRetrying={isRetrying}
              onCancel={onCancel}
              isCancelling={isCancelling}
              extra={failedAt}
            />
          )}
        </CardRow>
      )}
      {logSteps.map((step) => (
        <LogRow key={step.id} run={run} step={step} />
      ))}
    </>
  );
};
