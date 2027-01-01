import { BACKEND_URL_V2, SupportedMiddlewareChain } from '@/constants';
import {
  Address,
  RequestedTransfer,
  ServiceConfigId,
  TransferResult,
} from '@/types';
import { sendMoneyRequest } from '@/utils';

export type TokenAmountMap = {
  [address: Address]: string; // amount (in wei/units)
};

export type ChainFunds = Partial<{
  [chain in SupportedMiddlewareChain]: {
    [address: Address]: TokenAmountMap;
  };
}>;

/** Sends funds from the Pearl Wallet to an agent's wallets. */
const fundAgent = ({
  funds,
  serviceConfigId,
  requested,
}: {
  funds: ChainFunds;
  serviceConfigId: ServiceConfigId;
  requested: RequestedTransfer[];
}): Promise<TransferResult> =>
  sendMoneyRequest(
    `${BACKEND_URL_V2}/service/${serviceConfigId}/fund`,
    funds,
    requested,
  );

export const FundService = {
  fundAgent,
};
