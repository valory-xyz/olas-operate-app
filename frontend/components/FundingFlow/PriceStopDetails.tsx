import { Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useEventCallback } from 'usehooks-ts';

import { FIVE_SECONDS_INTERVAL } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { FundingRunPriceStop } from '@/types/FundingRun';
import { getErrorMessage } from '@/utils/error';

import { PRICE_STOP } from './constants';
import { DepositAddress } from './DepositAddress';
import { FailureDetails } from './FailureDetails';
import { formatBaseUnits, getChainName } from './utils';

const { Text } = Typography;

type PriceStopDetailsProps = {
  priceStop: FundingRunPriceStop;
  onRefreshPrice: () => Promise<unknown>;
  isRefreshingPrice: boolean;
  /** Called with the amount on screen, in base units. */
  onAccept: (amount: string) => void;
  isAccepting: boolean;
  onCancel?: () => void;
  isCancelling?: boolean;
  extra?: string;
};

/** Retry only asks for the new price; the run goes on once the user accepts it. */
export const PriceStopDetails = ({
  priceStop,
  onRefreshPrice,
  isRefreshingPrice,
  onAccept,
  isAccepting,
  ...failureProps
}: PriceStopDetailsProps) => {
  const message = useMessageApi();
  const refreshPrice = useEventCallback(onRefreshPrice);
  const [isPriceShown, setIsPriceShown] = useState(false);
  const [expiredPriceAt, setExpiredPriceAt] = useState<number | null>(null);
  const [autoRefreshes, setAutoRefreshes] = useState(0);

  const { chain, symbol, decimals, deposit_address, new_amount } = priceStop;
  const format = (amount: string) =>
    `${formatBaseUnits(amount, decimals)} ${symbol}`;
  const isMoreNeeded = BigInt(priceStop.missing_amount) > BigInt(0);

  const handleRetry = async () => {
    try {
      await refreshPrice();
      setIsPriceShown(true);
    } catch (error) {
      console.error('Error reading the new price:', error);
      message.error(getErrorMessage(error));
    }
  };

  // The price on screen must still hold when the user accepts it.
  const expiresAt = priceStop.next_refresh_at * 1000;
  useEffect(() => {
    if (!isPriceShown || isAccepting) return;
    // At least 5 s apart, also when this computer's clock is ahead.
    const delay = Math.max(expiresAt - Date.now(), FIVE_SECONDS_INTERVAL);
    const timer = setTimeout(() => {
      setExpiredPriceAt(expiresAt);
      refreshPrice()
        .then(() => setExpiredPriceAt(null))
        .catch((error) => console.error('Error reading the new price:', error))
        .finally(() => setAutoRefreshes((count) => count + 1));
    }, delay);
    return () => clearTimeout(timer);
  }, [expiresAt, autoRefreshes, isAccepting, isPriceShown, refreshPrice]);

  if (!isPriceShown) {
    return (
      <FailureDetails
        {...failureProps}
        title={PRICE_STOP.title}
        description={[]}
        onRetry={handleRetry}
        isRetrying={isRefreshingPrice}
      />
    );
  }

  return (
    <FailureDetails
      {...failureProps}
      title={PRICE_STOP.title}
      description={[
        PRICE_STOP.newAmount(
          format(new_amount),
          format(priceStop.available_amount),
        ),
      ]}
      onRetry={() => onAccept(new_amount)}
      isRetrying={isAccepting}
      retryLabel="Continue"
      isRetryDisabled={
        isMoreNeeded || isRefreshingPrice || expiredPriceAt === expiresAt
      }
    >
      {isMoreNeeded && (
        <>
          <Text className="text-sm">
            {PRICE_STOP.missing(
              format(priceStop.missing_amount),
              getChainName(chain),
            )}
          </Text>
          <DepositAddress chain={chain} address={deposit_address} />
        </>
      )}
    </FailureDetails>
  );
};
