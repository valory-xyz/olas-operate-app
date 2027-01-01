import { CONTENT_TYPE_JSON_UTF8 } from '../../constants/headers';
import { BACKEND_URL } from '../../constants/urls';
import {
  CREATE_TIMED_OUT,
  CREATE_TIMEOUT_MS,
  FundingRunService,
} from '../../service/FundingRun';
import { CreateFundingRunRequest } from '../../types/FundingRun';
import { SafeCreationError } from '../../utils/error';
import { FUNDING_RUN_BASE_USDC, makeFundingRun } from '../helpers/factories';

const RUN_URL = `${BACKEND_URL}/funding_run`;
const RUN = makeFundingRun();

const mockResponse = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () =>
      Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
  } as Response);

beforeEach(() => {
  global.fetch = jest.fn();
});

describe('FundingRunService', () => {
  it('getSources unwraps the sources matrix', async () => {
    const sources = { base: [FUNDING_RUN_BASE_USDC] };
    (fetch as jest.Mock).mockReturnValue(mockResponse({ sources }));

    await expect(FundingRunService.getSources()).resolves.toEqual(sources);
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/sources`, {
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
    });
  });

  it('getActive returns null when no run is live', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(null));

    await expect(FundingRunService.getActive()).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/active`, {
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
    });
  });

  it('getCompletedOnboardRuns sends every id as a repeated parameter', async () => {
    const body = {
      runs: [{ service_config_id: 'sc-1', run_id: 'fr-1', finished_at: 1 }],
    };
    (fetch as jest.Mock).mockReturnValue(mockResponse(body));

    await expect(
      FundingRunService.getCompletedOnboardRuns(['sc-1', 'sc-2']),
    ).resolves.toEqual(body);
    expect(fetch).toHaveBeenCalledWith(
      `${RUN_URL}/completed_onboard?service_config_id=sc-1&service_config_id=sc-2`,
      { headers: { ...CONTENT_TYPE_JSON_UTF8 } },
    );
  });

  it('getCompletedOnboardRuns rejects on an error response', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse('boom', 500));

    const error = await FundingRunService.getCompletedOnboardRuns([
      'sc-1',
    ]).catch((e) => e);
    expect(error.message).toBe(
      'Failed to fetch completed onboard funding runs',
    );
  });

  it('create posts the request body', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(RUN));
    const request: CreateFundingRunRequest = {
      mode: 'deposit',
      source: { chain: 'base', token: FUNDING_RUN_BASE_USDC },
      destination: { chain: 'gnosis' },
      deposit_amounts: {
        '0x0000000000000000000000000000000000000000': '1000',
      },
    };

    await expect(FundingRunService.create(request)).resolves.toEqual(RUN);
    expect(fetch).toHaveBeenCalledWith(RUN_URL, {
      method: 'POST',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
      body: JSON.stringify(request),
      signal: expect.any(AbortSignal),
    });
  });

  it('create aborts a request that hangs past its timeout, with a readable message', async () => {
    jest.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      (fetch as jest.Mock).mockImplementation(
        (_url, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            signal = init.signal ?? undefined;
            signal?.addEventListener('abort', () =>
              reject(new Error('aborted')),
            );
          }),
      );
      const created = FundingRunService.create({
        mode: 'signer_gas',
        source: { chain: 'base', token: FUNDING_RUN_BASE_USDC },
        destination: { chain: 'gnosis' },
      });

      jest.advanceTimersByTime(CREATE_TIMEOUT_MS);

      await expect(created).rejects.toThrow(CREATE_TIMED_OUT);
      expect(signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshQuote posts force to the run route', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(RUN));

    await FundingRunService.refreshQuote(RUN.id);
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/${RUN.id}/refresh_quote`, {
      method: 'POST',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
      body: JSON.stringify({ force: true }),
    });
  });

  it('retry posts to the run route', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(RUN));

    await FundingRunService.retry(RUN.id);
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/${RUN.id}/retry`, {
      method: 'POST',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
    });
  });

  it('retry sends the amount the user accepted', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(RUN));

    await FundingRunService.retry(RUN.id, '10010000');
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/${RUN.id}/retry`, {
      method: 'POST',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
      body: JSON.stringify({ accepted_amount: '10010000' }),
    });
  });

  it('cancel deletes the run', async () => {
    (fetch as jest.Mock).mockReturnValue(mockResponse(RUN));

    await FundingRunService.cancel(RUN.id);
    expect(fetch).toHaveBeenCalledWith(`${RUN_URL}/${RUN.id}`, {
      method: 'DELETE',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
    });
  });

  it('throws the backend message on a 409', async () => {
    (fetch as jest.Mock).mockReturnValue(
      mockResponse(
        { error: 'Funding run conflicts with the current run state.' },
        409,
      ),
    );

    const error = await FundingRunService.retry(RUN.id).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe(
      'Funding run conflicts with the current run state.',
    );
  });

  const createRequest: CreateFundingRunRequest = {
    mode: 'onboard',
    source: { chain: 'base', token: FUNDING_RUN_BASE_USDC },
    destination: { chain: 'polygon' },
    service_config_id: 'sc-1',
  };

  it.each([
    [400, 'BACKUP_OWNER_NOT_LINKED', 'Invalid funding run request.'],
    [
      503,
      'BACKUP_OWNER_CHECK_FAILED',
      "Couldn't check the backup wallet. Please try again.",
    ],
  ] as const)(
    'create throws a SafeCreationError carrying %s',
    async (status, errorCode, message) => {
      (fetch as jest.Mock).mockReturnValue(
        mockResponse({ error: message, error_code: errorCode }, status),
      );

      const error = await FundingRunService.create(createRequest).catch(
        (e: unknown) => e,
      );

      expect(error).toBeInstanceOf(SafeCreationError);
      expect(error).toMatchObject({ message, code: errorCode });
    },
  );

  it('create falls back to a fixed message, with no code, when the body is not JSON', async () => {
    (fetch as jest.Mock).mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 502,
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      } as Response),
    );

    const error = await FundingRunService.create(createRequest).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(SafeCreationError);
    expect(error).toMatchObject({
      message: 'Failed to create the funding run',
      code: undefined,
    });
  });

  it('create keeps a body that carries only message', async () => {
    (fetch as jest.Mock).mockReturnValue(
      mockResponse({ message: 'Service not found' }, 404),
    );

    const error = await FundingRunService.create(createRequest).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(SafeCreationError);
    expect((error as Error).message).toBe('Service not found');
  });

  it('falls back to a fixed message when the error body is not JSON', async () => {
    (fetch as jest.Mock).mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 502,
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      } as Response),
    );

    const error = await FundingRunService.getActive().catch((e) => e);
    expect(error.message).toBe('Failed to fetch the active funding run');
  });
});
