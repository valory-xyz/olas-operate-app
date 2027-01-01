import { AddressZero } from '../../constants/address';
import { MiddlewareChainMap } from '../../constants/chains';
import { RequestedTransfer } from '../../types/Transfer';
import { PasswordAttemptsError } from '../../utils/error';
import { sendMoneyRequest } from '../../utils/moneyRequest';
import {
  DEFAULT_SAFE_ADDRESS,
  makeInsufficientGasError,
  makeTransferResult,
} from '../helpers/factories';
import { makeJsonResponse, makeTextResponse } from '../helpers/response';

const URL = 'http://localhost/fund';
const requested: RequestedTransfer[] = [
  {
    chain: MiddlewareChainMap.GNOSIS,
    token: AddressZero,
    symbol: 'XDAI',
    amount: '12',
  },
  {
    chain: MiddlewareChainMap.GNOSIS,
    token: DEFAULT_SAFE_ADDRESS,
    symbol: 'OLAS',
    amount: '5',
  },
];

const mockFetch = (reply: () => Promise<Response>) => {
  const fetchSpy = jest.fn(reply);
  global.fetch = fetchSpy as unknown as typeof fetch;
  return fetchSpy;
};

describe('sendMoneyRequest', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['sent', 200, makeTransferResult()],
    [
      'not_sent',
      400,
      makeTransferResult({
        outcome: 'not_sent',
        error: 'No gas',
        ...makeInsufficientGasError(),
      }),
    ],
    [
      'not_sent with an error the app does not know',
      409,
      makeTransferResult({ outcome: 'not_sent', error_code: 'SOMETHING_NEW' }),
    ],
    [
      'unknown',
      500,
      makeTransferResult({ outcome: 'unknown', error: 'Not confirmed' }),
    ],
  ])('returns a %s reply as it is', async (_name, status, reply) => {
    mockFetch(async () => makeJsonResponse(reply, status));
    await expect(sendMoneyRequest(URL, {}, requested)).resolves.toEqual(reply);
  });

  it.each<[string, () => Promise<Response>]>([
    ['a lost connection', async () => Promise.reject(new TypeError('lost'))],
    ['an empty reply', async () => makeTextResponse('', 500)],
    ['a broken reply', async () => makeTextResponse('{"outcome": "se')],
    ['a null reply', async () => makeJsonResponse(null)],
    ['a reply without outcome', async () => makeJsonResponse({ error: null })],
    [
      'an outcome that does not exist',
      async () =>
        makeJsonResponse({ ...makeTransferResult(), outcome: 'maybe' }),
    ],
    [
      'a reply without transfers',
      async () => makeJsonResponse({ outcome: 'sent', error: null }),
    ],
    [
      'a broken transfer',
      async () =>
        makeJsonResponse({
          outcome: 'sent',
          error: null,
          transfers: [{ chain: 'gnosis', token: AddressZero }],
        }),
    ],
  ])('counts %s as unknown, no token confirmed', async (_name, reply) => {
    const fetchSpy = mockFetch(reply);

    const result = await sendMoneyRequest(URL, {}, requested);

    expect(result.outcome).toBe('unknown');
    expect(result.transfers).toEqual(
      requested.map(({ chain, token }) => ({ chain, token, tx_hash: null })),
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('throws when the middleware refused to check the password', async () => {
    mockFetch(async () =>
      makeJsonResponse(
        { error: 'too_many_attempts', state: 'slowed', retry_after: 4 },
        429,
      ),
    );
    await expect(sendMoneyRequest(URL, {}, requested)).rejects.toEqual(
      new PasswordAttemptsError('slowed', 4),
    );
  });

  it('sets no time limit', async () => {
    const fetchSpy = mockFetch(async () =>
      makeJsonResponse(makeTransferResult()),
    );
    await sendMoneyRequest(URL, { a: 1 }, requested);
    expect(fetchSpy).toHaveBeenCalledWith(
      URL,
      expect.not.objectContaining({ signal: expect.anything() }),
    );
  });
});
