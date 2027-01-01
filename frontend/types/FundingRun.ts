import { MiddlewareChain } from '@/constants/chains';
import { ERROR_CODE } from '@/constants/errors';

import { Address } from './Address';
import { BackupOwnerErrorCode } from './BackupWallet';

/**
 * Mirrors the run object returned by every `/api/funding_run` route
 * (`FundingRunManager.run_json` in olas-operate-middleware).
 * Amounts are integer strings in base units; token `0x000…000` is native;
 * timestamps are Unix seconds.
 */

export type FundingRunMode = 'onboard' | 'deposit' | 'signer_gas';

export type FundingRunStatus =
  | 'AWAITING_DEPOSIT'
  | 'QUOTE_FAILED'
  | 'PROCESSING'
  | 'FAILED'
  | 'COMPLETED'
  | 'CANCELLED';

export type FundingStepKind =
  | 'RECEIVE'
  | 'BRIDGE'
  | 'NATIVE'
  | 'SWAP'
  | 'SAFE_AND_TRANSFER'
  | 'CLEAR_DELEGATION';

export type FundingStepStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';

export type FundingRunStep = {
  id: string;
  kind: FundingStepKind;
  status: FundingStepStatus;
  token: Address | null;
  amount: string | null;
  explorer_link: string | null;
  started_at: number | null;
  finished_at: number | null;
  is_slow: boolean;
  visible: boolean;
};

export type FundingRunQuote = {
  required_amount: string;
  received_amount: string;
  outstanding_amount: string;
  quoted_at: number;
  next_refresh_at: number;
  /** The coin that unused funds arrive in. */
  leftover_symbol: string;
  /** No bridge or swap; never re-quoted. */
  exact?: boolean;
};

export type FundingRunTokenAmount = {
  token: Address;
  /** `null` when the middleware can't read an unknown token's on-chain symbol. */
  symbol: string | null;
  amount: string;
};

export type FundingRun = {
  id: string;
  mode: FundingRunMode;
  status: FundingRunStatus;
  source: {
    chain: MiddlewareChain;
    token: Address;
    symbol: string;
    decimals: number;
    deposit_address: Address;
  };
  destination: {
    chain: MiddlewareChain;
    wallet: 'master_safe' | 'master_eoa';
  };
  /** The service an onboarding run funds; `null` in other modes. */
  service_config_id: string | null;
  /** The backup wallet the run creates the Pearl Safe with; `null` when it creates none. */
  backup_owner: Address | null;
  /** `null` until the first quote lands. */
  quote: FundingRunQuote | null;
  /** Why the last quote failed; set on `QUOTE_FAILED`. */
  quote_message: string | null;
  /** Net delivery: what the user gains after existing balances. Can be empty. */
  to_receive: FundingRunTokenAmount[];
  steps: FundingRunStep[];
  /**
   * Set by the middleware on `FAILED`. Nullable on every status because the
   * response is not validated, so readers must not assume it.
   */
  error: FundingRunError | null;
  /** Set on a run that failed with `PRICE_ABOVE_SHOWN`. */
  price_stop: FundingRunPriceStop | null;
};

/** The part of a run that stopped because it now costs more than was shown. */
export type FundingRunPriceStop = {
  chain: MiddlewareChain;
  token: Address;
  symbol: string;
  decimals: number;
  /** Where more of the token can be added. */
  deposit_address: Address;
  new_amount: string;
  available_amount: string;
  missing_amount: string;
  next_refresh_at: number;
};

export type FundingRunError = {
  step_id: string;
  message: string;
  /** A price stop, or the backup wallet `error_code` from the Safe step. */
  error_code?: BackupOwnerErrorCode | typeof ERROR_CODE.PRICE_ABOVE_SHOWN;
};

/** A service's latest `COMPLETED` onboard run (`GET /funding_run/completed_onboard`). */
export type CompletedOnboardRun = {
  service_config_id: string;
  run_id: string;
  finished_at: number;
};

export type CompletedOnboardRunsResponse = { runs: CompletedOnboardRun[] };

/** Middleware chain → accepted source tokens. */
export type FundingRunSources = Partial<Record<MiddlewareChain, Address[]>>;

type CreateFundingRunBase = {
  source: { chain: MiddlewareChain; token: Address };
  destination: { chain: MiddlewareChain };
};

export type CreateFundingRunRequest = CreateFundingRunBase &
  (
    | { mode: 'onboard'; service_config_id: string; backup_owner?: Address }
    | {
        mode: 'deposit';
        /** Amounts to deliver in base units, keyed by token address. */
        deposit_amounts: Record<Address, string>;
      }
    | { mode: 'signer_gas' }
  );
