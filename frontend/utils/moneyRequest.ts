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

/** Never logs the request body, which can hold the password. */
const logReply = (
  url: string,
  status: number,
  { outcome, error, error_code }: Record<string, unknown>,
) =>
  console.error('Money request not confirmed as sent:', {
    route: new URL(url).pathname,
    status,
    outcome,
    error,
    error_code,
  });

/** No time limit, as a transaction can take 10 minutes; an unclear answer is `unknown`. */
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
      // An unreadable body still has a status to log.
      body: (await response.json().catch(() => null)) as unknown,
    }))
    .catch((error) => {
      console.error(
        `No reply to the money request ${new URL(url).pathname}:`,
        error,
      );
      return null;
    });

  if (reply && isRecord(reply.body)) {
    const passwordAttemptsError = toPasswordAttemptsError(
      reply.status,
      reply.body as ApiErrorResponse,
    );
    if (passwordAttemptsError) throw passwordAttemptsError;
  }
  if (reply && isTransferResult(reply.body)) {
    if (reply.body.outcome !== 'sent') logReply(url, reply.status, reply.body);
    return reply.body;
  }
  if (reply) {
    logReply(url, reply.status, isRecord(reply.body) ? reply.body : {});
  }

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
