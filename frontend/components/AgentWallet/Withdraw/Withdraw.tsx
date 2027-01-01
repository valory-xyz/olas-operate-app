import { Flex } from 'antd';
import { round, sumBy } from 'lodash';
import { useCallback } from 'react';

import { MoneyActionWindow } from '@/components/MoneyAction';
import { getRequestedTransfers } from '@/components/MoneyAction/utils';
import { cardStyles } from '@/components/ui';
import { TokenSymbolMap } from '@/config/tokens';
import { AddressZero, PAGES } from '@/constants';
import {
  useBalanceContext,
  useMoneyAction,
  usePageState,
  useServices,
} from '@/hooks';
import { ServicesService } from '@/service/Services';

import { useAgentWallet } from '../AgentWalletProvider';
import { STEPS } from '../types';
import { ChainAndAmountOverview } from './ChainAndAmountOverview';

/** The agent's own assets, with the OLAS that comes back from staking added. */
const useDecommissionTransfers = () => {
  const { selectedAgentConfig, selectedService } = useServices();
  const { availableAssets } = useAgentWallet();
  const { getStakedOlasBalanceByServiceConfigId } = useBalanceContext();

  const stakedOlas = getStakedOlasBalanceByServiceConfigId(
    selectedService?.service_config_id,
  );
  const olasInWallet = sumBy(
    availableAssets.filter(({ symbol }) => symbol === TokenSymbolMap.OLAS),
    'amount',
  );
  return getRequestedTransfers(selectedAgentConfig.evmHomeChainId, [
    // Rounded, as 0.7 + 0.1 is 0.7999999999999999.
    {
      symbol: TokenSymbolMap.OLAS,
      amount: round(olasInWallet + stakedOlas, 12),
    },
    ...availableAssets.filter(({ symbol }) => symbol !== TokenSymbolMap.OLAS),
  ]);
};

type EnterWithdrawalAddressProps = { onBack: () => void };

export const Withdraw = ({ onBack }: EnterWithdrawalAddressProps) => {
  const { selectedService } = useServices();
  const { setFundInitialValues, setFundEntrySource, updateStep } =
    useAgentWallet();
  const { goto } = usePageState();
  const requested = useDecommissionTransfers();
  const action = useMoneyAction({ holdsAutoRun: true });
  const { run } = action;

  const serviceConfigId = selectedService?.service_config_id;
  const handleWithdrawFunds = useCallback(() => {
    if (!serviceConfigId) return;
    run({
      requested,
      send: () =>
        ServicesService.withdrawBalance({ serviceConfigId, requested }),
    });
  }, [requested, run, serviceConfigId]);

  const gotoPearlWallet = () => goto(PAGES.PearlWallet);

  return (
    <Flex gap={16} vertical style={cardStyles}>
      <ChainAndAmountOverview
        onBack={onBack}
        onWithdraw={handleWithdrawFunds}
      />

      <MoneyActionWindow
        action={action}
        subject="Withdrawal"
        inProgress={{
          title: 'Agent Decommission in Progress',
          description: 'It usually takes 3-4 minutes.',
          padding: '48px 32px',
        }}
        sent={{
          description: 'Funds transferred to the Pearl wallet.',
          button: { label: 'Go to Pearl Wallet', onClick: gotoPearlWallet },
        }}
        unknownButton={{
          label: 'View Pearl Wallet',
          onClick: gotoPearlWallet,
        }}
        gasCase="agent-withdraw"
        onFundGas={(gasError) => {
          // `prefill_amount_wei` is always the native gas token (backend contract:
          // it's looked up from DEFAULT_EOA_TOPUPS[chain][ZERO_ADDRESS]), so key
          // it by AddressZero — FundAgent maps AddressZero → the chain's native
          // symbol automatically via TOKEN_CONFIG.
          setFundInitialValues({ [AddressZero]: gasError.prefill_amount_wei });
          // The withdrawal signer is the AgentEOA. Force all native gas to the
          // EOA in the Fund Agent flow rather than letting the EOA-vs-Safe split
          // route it to the Safe based on a stale eoaTokenRequirements poll.
          setFundEntrySource('gas-error');
          updateStep(STEPS.FUND_AGENT);
        }}
        onTryAgain={handleWithdrawFunds}
      />
    </Flex>
  );
};
