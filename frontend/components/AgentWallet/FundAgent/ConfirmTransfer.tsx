import { isEmpty, set, values } from 'lodash';
import { useCallback, useMemo } from 'react';

import { BalanceGuard, BalanceGuardedButton } from '@/components/BalanceStatus';
import { MoneyActionWindow } from '@/components/MoneyAction';
import { getRequestedTransfers } from '@/components/MoneyAction/utils';
import { TOKEN_CONFIG, TokenSymbol } from '@/config/tokens';
import { AddressZero, MiddlewareChain, PAGES } from '@/constants';
import {
  BalanceStatus,
  MoneyRequest,
  useAgentFundingRequests,
  useMoneyAction,
  usePageState,
  useService,
  useServices,
} from '@/hooks';
import {
  type ChainFunds,
  FundService,
  type TokenAmountMap,
} from '@/service/Fund';
import {
  Address,
  Maybe,
  TokenAmounts,
  TokenBalanceRecord,
  TransferOutcome,
} from '@/types';
import { bigintMin } from '@/utils';
import { asEvmChainId } from '@/utils/middlewareHelpers';
import { parseUnits } from '@/utils/numberFormatters';

import { useAgentWallet } from '../AgentWalletProvider';

type ConfirmTransferProps = {
  canTransfer?: boolean;
  /** The Pearl Wallet balance the funds come from */
  balanceStatus: BalanceStatus;
  fundsToTransfer: TokenAmounts;
  /** The window was closed: the money went out, may have gone out, or didn't. */
  onClose: (outcome: TransferOutcome) => void;
};

/**
 * Prepares ChainFunds for a funding request.
 *
 * Converts user-entered amounts into keyed by token address amounts, allocating funds
 * to the service EOA first to cover its requirements, and sending any remainder to safe.
 *
 * When `forceEoaOnly` is true, native gas (AddressZero) bypasses the EOA-vs-Safe split
 * and routes 100% to the EOA — used when the user entered this flow from an
 * INSUFFICIENT_SIGNER_GAS modal where the EOA is the wallet that needs funding.
 * ERC20 amounts still follow the regular split.
 */
export const prepareAgentFundsForTransfer = ({
  fundsToTransfer,
  middlewareHomeChainId,
  serviceSafe,
  serviceEoa,
  eoaTokenRequirements,
  forceEoaOnly = false,
}: {
  fundsToTransfer: TokenAmounts;
  middlewareHomeChainId: MiddlewareChain;
  serviceSafe: { address: Address };
  serviceEoa: { address: Address };
  eoaTokenRequirements: Maybe<TokenBalanceRecord>;
  forceEoaOnly?: boolean;
}): ChainFunds => {
  const chainTokenConfig = TOKEN_CONFIG[asEvmChainId(middlewareHomeChainId)];
  const tokenAmountsByAddress: TokenAmountMap = {};

  Object.entries(fundsToTransfer).forEach(([untypedSymbol, { amount }]) => {
    const symbol = untypedSymbol as TokenSymbol;
    if (amount > 0 && chainTokenConfig[symbol]) {
      const tokenConfig = chainTokenConfig[symbol];
      if (!tokenConfig) return;

      const { address: tokenAddress, decimals } = tokenConfig;
      tokenAmountsByAddress[tokenAddress ?? AddressZero] = parseUnits(
        amount,
        decimals,
      );
    }
  });

  // Build agent funds fulfilling EOA requirements first, send remainder to Safe
  const eoaAddress = serviceEoa.address;
  const agentFunds: Record<Address, TokenAmountMap> = {};

  Object.entries(tokenAmountsByAddress).forEach(([tokenAddress, amount]) => {
    const amountBigInt = BigInt(amount);

    // Gas-error entry: route all native gas to the EOA regardless of the
    // polled eoaTokenRequirements (which may report 0 if the EOA is fine
    // for "normal operation" but not for the specific failed transaction).
    if (forceEoaOnly && tokenAddress === AddressZero) {
      set(agentFunds, `${eoaAddress}.${tokenAddress}`, amountBigInt.toString());
      return;
    }

    const requiredForEoa = BigInt(
      (eoaTokenRequirements?.[tokenAddress as Address] as string) || '0',
    );
    const allocateToEoa = bigintMin(amountBigInt, requiredForEoa);

    if (allocateToEoa > 0n) {
      set(
        agentFunds,
        `${eoaAddress}.${tokenAddress}`,
        allocateToEoa.toString(),
      );
    }

    const remaining = amountBigInt - allocateToEoa;
    if (remaining > 0n) {
      const safeAddress = serviceSafe.address;
      set(agentFunds, [safeAddress, tokenAddress], remaining.toString());
    }
  });

  const fundsTo: ChainFunds = {
    [middlewareHomeChainId]: agentFunds,
  };

  return fundsTo;
};

export const ConfirmTransfer = ({
  canTransfer,
  balanceStatus,
  fundsToTransfer,
  onClose,
}: ConfirmTransferProps) => {
  const { selectedAgentConfig, selectedService } = useServices();
  const { serviceSafes, serviceEoa } = useService(
    selectedService?.service_config_id,
  );
  const { eoaTokenRequirements } = useAgentFundingRequests();
  const { fundEntrySource, setFundEntrySource } = useAgentWallet();
  const { goto } = usePageState();
  const action = useMoneyAction();
  const { request, run, state } = action;

  const { middlewareHomeChainId, evmHomeChainId } = selectedAgentConfig;
  const serviceSafe = useMemo(
    () => serviceSafes?.find(({ evmChainId }) => evmChainId === evmHomeChainId),
    [serviceSafes, evmHomeChainId],
  );

  const sendFunds = useCallback(
    async (moneyRequest: MoneyRequest) => {
      const result = await run(moneyRequest);
      // Gas-error entry has been satisfied; future entries (e.g. via
      // AgentLowBalanceAlert) should use the default EOA-vs-Safe split.
      if (result?.outcome === 'sent') setFundEntrySource('normal');
    },
    [run, setFundEntrySource],
  );

  const handleConfirmTransfer = useCallback(() => {
    if (!serviceSafe || !serviceEoa || !selectedService) {
      throw new Error('Agents wallets are not available.');
    }

    const funds = prepareAgentFundsForTransfer({
      fundsToTransfer,
      middlewareHomeChainId,
      serviceSafe,
      serviceEoa,
      eoaTokenRequirements,
      forceEoaOnly: fundEntrySource === 'gas-error',
    });
    const requested = getRequestedTransfers(
      evmHomeChainId,
      Object.entries(fundsToTransfer).map(([symbol, { amount }]) => ({
        symbol: symbol as TokenSymbol,
        amount,
      })),
    );

    sendFunds({
      requested,
      send: () =>
        FundService.fundAgent({
          funds,
          serviceConfigId: selectedService.service_config_id,
          requested,
        }),
    });
  }, [
    sendFunds,
    fundsToTransfer,
    middlewareHomeChainId,
    evmHomeChainId,
    selectedService,
    serviceSafe,
    serviceEoa,
    eoaTokenRequirements,
    fundEntrySource,
  ]);

  const canConfirmTransfer = useMemo(() => {
    if (!serviceSafe) return false;
    if (isEmpty(fundsToTransfer)) return false;

    // Check if all amounts are zero
    if (values(fundsToTransfer).every((x) => x.amount === 0)) return false;

    return canTransfer;
  }, [fundsToTransfer, serviceSafe, canTransfer]);

  const isBalanceUnknown = balanceStatus.status === 'never_read';
  const balanceGuard: BalanceGuard = {
    balance: balanceStatus,
    action: 'fund_agent',
  };

  return (
    <>
      <BalanceGuardedButton
        guard={balanceGuard}
        disabled={
          (!canConfirmTransfer && !isBalanceUnknown) ||
          state.step === 'in_progress'
        }
        onClick={handleConfirmTransfer}
        type="primary"
        className="w-full"
        size="large"
      >
        Confirm Transfer
      </BalanceGuardedButton>

      <MoneyActionWindow
        action={action}
        subject="Transfer"
        inProgress={{
          title: 'Transfer in Progress',
          description: 'It usually takes 1-2 minutes.',
        }}
        sent={{ description: 'Funds transferred to the Agent wallet.' }}
        unknownButton={{ label: 'View Agent Wallet' }}
        gasCase="fund-agent"
        onFundGas={({ chain }) => goto(PAGES.FundPearlWallet, { chain })}
        onTryAgain={() => request && sendFunds(request)}
        balanceGuard={balanceGuard}
        onClose={onClose}
      />
    </>
  );
};
