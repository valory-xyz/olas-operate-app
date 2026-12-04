import { Button, Flex, Typography } from 'antd';
import { useEffect } from 'react';
import styled from 'styled-components';

import {
  CardFlex,
  ChainLogo,
  InfoTooltip,
  Segmented,
  Tooltip,
  WalletsTooltip,
} from '@/components/ui';
import { CHAIN_CONFIG } from '@/config/chains';
import { COLOR, EvmChainId } from '@/constants';
import { usePearlWallet } from '@/context/PearlWalletProvider';
import { useMasterWalletContext } from '@/hooks';
import { asMiddlewareChain } from '@/utils';

import { TransactionHistory } from '../../History';
import { WalletChain } from '../../types';
import { AvailableAssetsTable } from './AvailableAssetsTable';
import { LowPearlWalletBalanceAlert } from './LowPearlWalletBalanceAlert';
import { StakedAssetsTable } from './StakedAssetsTable';
import { useChainTabsMode } from './useChainTabsMode';

const { Text, Title } = Typography;

const AvailableAssetsTooltip = () => {
  const { masterEoa, getMasterSafeOf } = useMasterWalletContext();
  const { walletChainId } = usePearlWallet();
  const masterSafe = getMasterSafeOf
    ? getMasterSafeOf(walletChainId!)
    : undefined;

  return (
    <WalletsTooltip
      type="pearl"
      eoaAddress={masterEoa?.address}
      safeAddress={masterSafe?.address}
      middlewareHomeChainId={asMiddlewareChain(walletChainId!)}
    />
  );
};

const StakedAssetsTooltip = () => (
  <InfoTooltip
    size="medium"
    styles={{ body: { padding: 12 } }}
    iconSize={18}
    iconColor={COLOR.BLACK}
  >
    Shows which agents on this chain have assets staked
  </InfoTooltip>
);

const PearlWalletTitle = () => (
  <Flex vertical gap={12}>
    <Title level={3} className="m-0">
      Pearl Wallet
    </Title>
    <Text type="secondary">
      Manage your funds and power your agents for their on-chain activity.
    </Text>
  </Flex>
);

const AvailableAssets = ({ chainName }: { chainName?: string }) => (
  <Flex vertical gap={12}>
    <Flex align="center" gap={8}>
      <Title level={5} className="m-0 text-lg">
        {chainName ? `Available Assets on ${chainName}` : 'Available Assets'}
      </Title>
      <AvailableAssetsTooltip />
    </Flex>
    <CardFlex $noBorder>
      <AvailableAssetsTable />
    </CardFlex>
  </Flex>
);

const StakedAssets = () => (
  <Flex vertical gap={12}>
    <Flex align="center" gap={8}>
      <Title level={5} className="m-0 text-lg">
        Staked Assets
      </Title>
      <StakedAssetsTooltip />
    </Flex>
    <CardFlex $noBorder>
      <StakedAssetsTable />
    </CardFlex>
  </Flex>
);

const ChainTabsRow = styled.div`
  position: relative;
`;

// Zero-size clip, so the wider-than-the-row copy adds no page overflow.
const HiddenNamedTabsClip = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
`;

const HiddenNamedTabs = styled.div`
  width: max-content;
`;

const CHAIN_LOGO_SIZE = 24;

const NamedChainLabel = ({ chain }: { chain: WalletChain }) => (
  <Flex gap={8}>
    <ChainLogo
      chainId={chain.chainId}
      alt={chain.chainName}
      size={CHAIN_LOGO_SIZE}
    />
    <Text>{chain.chainName}</Text>
  </Flex>
);

// Carries the tab's padding so the tooltip triggers across the whole tab.
const IconTabTrigger = styled.div`
  display: flex;
  justify-content: center;
  width: 100%;
  padding: 8px 0;
`;

const IconChainLabel = ({ chain }: { chain: WalletChain }) => (
  <Tooltip title={chain.chainName}>
    <IconTabTrigger>
      <ChainLogo
        chainId={chain.chainId}
        alt={chain.chainName}
        size={CHAIN_LOGO_SIZE}
      />
    </IconTabTrigger>
  </Tooltip>
);

type ChainTabsProps = {
  chains: WalletChain[];
  value: EvmChainId;
  onChange: (chainId: EvmChainId) => void;
};

const ChainTabs = ({ chains, value, onChange }: ChainTabsProps) => {
  const { mode, rowRef, namedTabsRef } = useChainTabsMode();
  const namedOptions = chains.map((chain) => ({
    value: chain.chainId,
    label: <NamedChainLabel chain={chain} />,
  }));

  return (
    <ChainTabsRow ref={rowRef}>
      <HiddenNamedTabsClip aria-hidden>
        <HiddenNamedTabs ref={namedTabsRef}>
          <Segmented value={value} options={namedOptions} />
        </HiddenNamedTabs>
      </HiddenNamedTabsClip>
      <Segmented
        value={value}
        onChange={onChange}
        iconOnly={mode === 'icons'}
        options={
          mode === 'icons'
            ? chains.map((chain) => ({
                value: chain.chainId,
                label: <IconChainLabel chain={chain} />,
              }))
            : namedOptions
        }
      />
    </ChainTabsRow>
  );
};

type BalancesAndAssetsProps = {
  onWithdraw: () => void;
  onDeposit: () => void;
};

export const BalancesAndAssets = ({
  onWithdraw,
  onDeposit,
}: BalancesAndAssetsProps) => {
  const {
    chains,
    walletChainId,
    onWalletChainChange,
    onReset,
    masterSafeAddress,
  } = usePearlWallet();

  const hasChainTabs = !!walletChainId && chains.length >= 2;

  // reset the state when we enter the pearl wallet screen
  useEffect(() => {
    onReset();
  }, [onReset]);

  return (
    <Flex vertical gap={32}>
      <CardFlex $noBorder>
        <Flex vertical>
          <Flex justify="space-between" align="end" gap={40}>
            <PearlWalletTitle />
            <Flex gap={8}>
              <Button onClick={onWithdraw}>Withdraw</Button>
              <Tooltip
                title={
                  masterSafeAddress ? null : 'Complete agent setup to enable'
                }
              >
                <Button
                  onClick={onDeposit}
                  type="primary"
                  disabled={!masterSafeAddress}
                >
                  Deposit
                </Button>
              </Tooltip>
            </Flex>
          </Flex>
          <LowPearlWalletBalanceAlert />
        </Flex>
      </CardFlex>

      {hasChainTabs && (
        <ChainTabs
          chains={chains}
          value={walletChainId}
          onChange={(chainId) => onWalletChainChange(chainId)}
        />
      )}

      <AvailableAssets
        chainName={hasChainTabs ? CHAIN_CONFIG[walletChainId].name : undefined}
      />
      <StakedAssets />
      <TransactionHistory />
    </Flex>
  );
};
