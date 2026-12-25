import { Button, Flex, QRCode, Skeleton, Typography } from 'antd';
import { TbCopy } from 'react-icons/tb';
import styled from 'styled-components';

import { InfoTooltip } from '@/components/ui';
import { COLOR, COPY_ADDRESS_FAILED_MESSAGE } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { FundingRun } from '@/types/FundingRun';
import { copyToClipboard } from '@/utils/copyToClipboard';

import {
  DEPOSIT_INSTRUCTION,
  LEFTOVER_TOOLTIP,
  QR_CAPTION,
  QUOTE_COPY,
} from './constants';
import { FailureDetails } from './FailureDetails';
import { QuoteCountdown } from './QuoteCountdown';
import { Banner, CardRow, SectionRow, TokenIcon } from './styles';
import {
  formatBaseUnits,
  getChainImage,
  getChainName,
  getChainNativeSymbol,
  getTokenImage,
} from './utils';

const { Text, Title } = Typography;

const AddressBox = styled(Flex)`
  border: 1px solid ${COLOR.GRAY_3};
  border-radius: 10px;
  overflow: hidden;

  > * {
    padding: 8px 12px;
  }

  > :first-child {
    padding: 8px 12px 8px 8px;
  }
`;

const AddressText = styled(Text)`
  flex: 1;
  min-width: 0;
  background: ${COLOR.BACKGROUND};
  border-left: 1px solid ${COLOR.GRAY_3};
  border-right: 1px solid ${COLOR.GRAY_3};
`;

const QrBox = styled(Flex)`
  && {
    height: 132px;
    padding: 4px 24px 4px 4px;
  }
  background: ${COLOR.BACKGROUND};
  border-radius: 16px;
`;

const QrTile = styled.div`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 124px;
  height: 124px;
  border: 1px solid ${COLOR.GRAY_3};
  box-sizing: border-box;
  border-radius: 12px;
  background: ${COLOR.WHITE};
`;

// Lets the countdown drop to its own line instead of breaking the amount.
const AmountRow = styled(Flex)`
  && {
    row-gap: 16px;
  }
`;

const AmountAndSymbol = styled(Flex)`
  && {
    white-space: nowrap;
    flex-shrink: 0;
  }
`;

const AmountTitle = styled(Title)`
  && {
    font-size: 32px;
    line-height: 40px;
    font-weight: 600;
  }
`;

// Sized as ui/SmallInputSkeleton is; the block wrapper drops the text line box that would make it taller than the bar.
const SkeletonBar = styled(Skeleton.Input).attrs({ active: false })<{
  $width: number;
  $height: number;
  $radius: number;
}>`
  &&& {
    display: block;
    line-height: 0;
  }

  &&& .ant-skeleton-input {
    width: ${({ $width }) => $width}px;
    min-width: ${({ $width }) => $width}px;
    height: ${({ $height }) => $height}px;
    border-radius: ${({ $radius }) => $radius}px;
  }
`;

const GettingQuote = () => (
  <>
    <Banner tone="progress">{QUOTE_COPY.gettingQuote}</Banner>
    <SectionRow vertical gap={16}>
      <Flex gap={16} align="center">
        <SkeletonBar $width={120} $height={36} $radius={8} />
        <SkeletonBar $width={150} $height={16} $radius={4} />
      </Flex>
      <SkeletonBar $width={340} $height={16} $radius={4} />
    </SectionRow>
  </>
);

type QuoteFailedProps = {
  onRetry: () => void;
  isRetrying: boolean;
  title?: string | null;
  description?: string;
};

const QuoteFailed = ({
  onRetry,
  isRetrying,
  title,
  description,
}: QuoteFailedProps) => {
  // Connection advice only fits the generic failure, not a specific reason such as an unroutable token.
  const isGeneric = !title || title === QUOTE_COPY.failedTitle;
  const advice =
    description || (isGeneric ? QUOTE_COPY.failedDescription : null);
  return (
    <>
      <Banner tone="progress">{QUOTE_COPY.gettingQuote}</Banner>
      <CardRow>
        <FailureDetails
          title={title || QUOTE_COPY.failedTitle}
          description={advice ? [advice] : []}
          onRetry={onRetry}
          isRetrying={isRetrying}
        />
      </CardRow>
    </>
  );
};

const ReceiptBanner = ({ run }: { run: FundingRun }) => {
  const { quote, source } = run;
  if (!quote) return null;
  const received = BigInt(quote.received_amount);
  const outstanding = BigInt(quote.outstanding_amount);

  if (received === BigInt(0)) {
    return <Banner tone="info">{QUOTE_COPY.waiting}</Banner>;
  }
  if (outstanding === BigInt(0)) {
    return (
      <Banner tone="success">
        {`${formatBaseUnits(quote.received_amount, source.decimals)} ${source.symbol} received!`}
      </Banner>
    );
  }
  return (
    <Banner tone="info">
      {`${formatBaseUnits(quote.received_amount, source.decimals)} ${source.symbol} received`}
    </Banner>
  );
};

type QuoteAndDepositProps = {
  /** `null` while the first run is being created. */
  run: FundingRun | null;
  /** Creating the run failed outright, before any run existed. */
  createError: Error | null;
  onRetryCreate: () => void;
  onRefreshQuote: () => void;
  isRefreshing: boolean;
};

export const QuoteAndDeposit = ({
  run,
  createError,
  onRetryCreate,
  onRefreshQuote,
  isRefreshing,
}: QuoteAndDepositProps) => {
  const message = useMessageApi();
  const address = run?.source.deposit_address;

  const handleCopy = () => {
    if (!address) return;
    copyToClipboard(address)
      .then(() => message.success('Address copied!'))
      .catch(() => message.error(COPY_ADDRESS_FAILED_MESSAGE));
  };

  if (!run) {
    return createError ? (
      <QuoteFailed
        onRetry={onRetryCreate}
        isRetrying={false}
        description={createError.message}
      />
    ) : (
      <GettingQuote />
    );
  }
  if (run.status === 'QUOTE_FAILED') {
    return (
      <QuoteFailed
        onRetry={onRefreshQuote}
        isRetrying={isRefreshing}
        title={run.quote_message}
      />
    );
  }
  // No address is ever shown without a quote.
  if (!run.quote || !address) return <GettingQuote />;

  const { source, quote } = run;
  const chainName = getChainName(source.chain);

  return (
    <>
      <ReceiptBanner run={run} />
      <SectionRow vertical gap={24}>
        <Flex vertical gap={16}>
          <AmountRow justify="space-between" align="center" wrap>
            <Flex gap={8} align="center">
              <TokenIcon
                src={getTokenImage(source.symbol)}
                alt={source.symbol}
                size={28}
              />
              <AmountAndSymbol gap={4} align="baseline">
                <AmountTitle level={3} className="m-0">
                  {formatBaseUnits(quote.outstanding_amount, source.decimals)}
                </AmountTitle>
                <Text className="text-lg">{source.symbol}</Text>
              </AmountAndSymbol>
              {!quote.exact && (
                <InfoTooltip placement="top">
                  {LEFTOVER_TOOLTIP(
                    getChainNativeSymbol(run.destination.chain),
                  )}
                </InfoTooltip>
              )}
            </Flex>
            {!quote.exact && (
              <QuoteCountdown
                nextRefreshAt={quote.next_refresh_at}
                onRefresh={onRefreshQuote}
                isRefreshing={isRefreshing}
              />
            )}
          </AmountRow>
          <Text className="text-sm text-neutral-tertiary">
            {DEPOSIT_INSTRUCTION(chainName)}
          </Text>
        </Flex>
        <AddressBox align="center">
          <Flex gap={6} align="center">
            <TokenIcon
              src={getChainImage(source.chain)}
              alt={chainName}
              size={16}
            />
            <Text className="text-sm">{chainName}</Text>
          </Flex>
          <AddressText className="text-sm" ellipsis>
            {address}
          </AddressText>
          <Button
            type="text"
            size="small"
            icon={<TbCopy size={16} />}
            onClick={handleCopy}
          >
            Copy
          </Button>
        </AddressBox>
        <QrBox gap={16} align="center">
          <QrTile>
            <QRCode value={address} size={92} bordered={false} />
          </QrTile>
          <Flex vertical>
            {QR_CAPTION(source.symbol, chainName).map((line) => (
              <Text key={line} className="text-sm text-neutral-tertiary">
                {line}
              </Text>
            ))}
          </Flex>
        </QrBox>
      </SectionRow>
    </>
  );
};
