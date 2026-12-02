import { Button, Typography } from 'antd';
import { useEffect, useMemo } from 'react';
import styled from 'styled-components';

import { getNativeTokenSymbol } from '@/config/tokens';
import {
  AddressZero,
  COLOR,
  IS_TRANSAK_UNAVAILABLE,
  MIN_ONRAMP_AMOUNT,
  ON_RAMP_CHAIN_MAP,
  SETUP_SCREEN,
  TRANSAK_NETWORKS,
} from '@/constants';
import {
  useGetBridgeRequirementsParams,
  useOnRampContext,
  useServices,
  useSetup,
  useTotalFiatFromNativeToken,
  useTotalNativeTokenRequired,
} from '@/hooks';
import { asMiddlewareChain } from '@/utils/middlewareHelpers';

import { Alert, CardFlex, CardTitle, TokenRequirements } from '../../../ui';

const OnRampMethodCardCard = styled(CardFlex)`
  width: 370px;
  border-color: ${COLOR.WHITE};

  .ant-card-body {
    height: 100%;
  }
`;

const { Paragraph } = Typography;

/**
 * Hook to set the network config required for Onramping in case of "onboarding"
 */
const useOnRampNetworkConfig = () => {
  const { selectedAgentConfig } = useServices();
  const { updateNetworkConfig } = useOnRampContext();

  const { selectedChainId, onRampChainId, networkName, cryptoCurrencyCode } =
    useMemo(() => {
      const selectedChainId = selectedAgentConfig.evmHomeChainId;
      const homeChainName = asMiddlewareChain(selectedChainId);
      const onRampChainId = ON_RAMP_CHAIN_MAP[homeChainName];
      return {
        selectedChainId,
        onRampChainId,
        networkName: TRANSAK_NETWORKS[onRampChainId],
        cryptoCurrencyCode: getNativeTokenSymbol(onRampChainId),
      };
    }, [selectedAgentConfig]);

  useEffect(() => {
    updateNetworkConfig({
      networkId: onRampChainId,
      networkName,
      cryptoCurrencyCode,
      selectedChainId,
    });
  }, [
    updateNetworkConfig,
    onRampChainId,
    networkName,
    cryptoCurrencyCode,
    selectedChainId,
  ]);

  return { selectedChainId, onRampChainId, networkName, cryptoCurrencyCode };
};

export const OnRampMethodCard = () => {
  const { goto } = useSetup();
  const { selectedChainId, onRampChainId } = useOnRampNetworkConfig();

  // Get requirements params function (use 'to' direction for on-ramping)
  const getOnRampRequirementsParams = useGetBridgeRequirementsParams(
    onRampChainId,
    AddressZero,
    'to',
  );

  const {
    isLoading: isNativeTokenLoading,
    hasError: hasNativeTokenError,
    totalNativeToken,
  } = useTotalNativeTokenRequired(
    onRampChainId,
    selectedChainId,
    getOnRampRequirementsParams,
    'onboard',
  );
  const { isLoading: isFiatLoading, data: totalFiatDetails } =
    useTotalFiatFromNativeToken({
      nativeTokenAmount: hasNativeTokenError ? undefined : totalNativeToken,
      selectedChainId,
    });
  const isLoading = isNativeTokenLoading || isFiatLoading;

  const isFiatAmountTooLow = useMemo(() => {
    if (isLoading) return false;
    if (isNativeTokenLoading) return false;
    if (hasNativeTokenError) return false;
    if (totalNativeToken === 0) return true;
    if (
      totalFiatDetails?.fiatAmount &&
      totalFiatDetails.fiatAmount < MIN_ONRAMP_AMOUNT
    ) {
      return true;
    }
    return false;
  }, [
    totalFiatDetails,
    isLoading,
    isNativeTokenLoading,
    totalNativeToken,
    hasNativeTokenError,
  ]);

  return (
    <OnRampMethodCardCard>
      <div className="fund-method-card-body">
        <CardTitle>Buy</CardTitle>
        <Paragraph type="secondary" style={{ minHeight: '4.5rem' }}>
          Pay in fiat by using your credit or debit card — perfect for speed and
          ease!
        </Paragraph>
        {IS_TRANSAK_UNAVAILABLE ? (
          <Alert
            type="warning"
            showIcon
            message="Service is temporarily unavailable."
            className="text-sm"
          />
        ) : (
          <TokenRequirements
            fiatAmount={totalFiatDetails?.fiatAmount ?? 0}
            isLoading={isLoading}
            hasError={hasNativeTokenError}
            fundType="onRamp"
          />
        )}
      </div>
      {IS_TRANSAK_UNAVAILABLE ? (
        <Button type="primary" size="large" className="mt-auto" disabled>
          Buy Crypto with USD
        </Button>
      ) : isFiatAmountTooLow ? (
        <Alert
          message={`The minimum value of crypto to buy with your credit card is $${MIN_ONRAMP_AMOUNT}.`}
          type="info"
          showIcon
          className="text-sm"
        />
      ) : (
        <Button
          type="primary"
          size="large"
          className="mt-auto"
          onClick={() => goto(SETUP_SCREEN.SetupOnRamp)}
          disabled={isLoading || hasNativeTokenError}
        >
          Buy Crypto with USD
        </Button>
      )}
    </OnRampMethodCardCard>
  );
};
