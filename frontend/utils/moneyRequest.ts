import {
  CONTENT_TYPE_JSON_UTF8,
  EXPLORER_URL_BY_MIDDLEWARE_CHAIN,
} from '@/constants';
import {
  RequestedTransfer,
  TRANSFER_OUTCOMES,
  TransferEntry,
  TransferResult,
} from '@/types';

import { ApiErrorResponse, toPasswordAttemptsError } from './error';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isTransferEntry = (value: unknown): value is TransferEntry =>
  isRecord(value) &&
  typeof value.chain === 'string' &&
  value.chain in EXPLORER_URL_BY_MIDDLEWARE_CHAIN &&
  typeof value.token === 'string' &&
  (value.tx_hash === null || typeof value.tx_hash === 'string');

const isTransferResult = (value: unknown): value is TransferResult =>
  isRecord(value) &&
  TRANSFER_OUTCOMES.some((outcome) => outcome === value.outcome) &&
  Array.isArray(value.transfers) &&
  value.transfers.every(isTransferEntry);

/**
 * Sends a money request once, with no time limit: a transaction can take the
 * middleware 10 minutes. Any answer that doesn't say what happened means the
 * money may have gone out, so it counts as `unknown`.
 *
 * @throws PasswordAttemptsError when the middleware refused to check the password
 */
export const sendMoneyRequest = async (
  url: string,
  body: unknown,
  requested: RequestedTransfer[],
): Promise<TransferResult> => {
  const reply = await fetch(url, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
    .then(async (response) => ({
      status: response.status,
      body: (await response.json()) as unknown,
    }))
    .catch((error) => {
      console.error('No usable reply to a money request:', error);
      return null;
    });

  if (reply && isRecord(reply.body)) {
    const passwordAttemptsError = toPasswordAttemptsError(
      reply.status,
      reply.body as ApiErrorResponse,
    );
    if (passwordAttemptsError) throw passwordAttemptsError;
  }
  if (reply && isTransferResult(reply.body)) return reply.body;

  return {
    outcome: 'unknown',
    error: 'No usable reply from the middleware',
    transfers: requested.map(({ chain, token }) => ({
      chain,
      token,
      tx_hash: null,
    })),
  };
};
