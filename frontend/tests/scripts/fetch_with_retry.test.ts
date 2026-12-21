/**
 * @jest-environment node
 */
import {
  fetchWithRetry,
  urlFailure,
} from '../../../scripts/js/fetch_with_retry';

const response = (status: number, body = '') =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  }) as Response;

describe('fetchWithRetry', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('retries a body read that fails, inside the same attempt loop', async () => {
    fetchMock.mockResolvedValue(response(200, 'yaml'));
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error('body stalled'))
      .mockResolvedValueOnce('yaml');

    await expect(
      fetchWithRetry('https://x/service.yaml', read, { retryDelayMs: 0 }),
    ).resolves.toEqual({ value: 'yaml' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives the last HTTP status when every try fails', async () => {
    fetchMock.mockResolvedValue(response(404));

    await expect(
      fetchWithRetry('https://x/missing', async () => 'never', {
        retryDelayMs: 0,
      }),
    ).resolves.toEqual({ failure: 'HTTP 404' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives a thrown error as the failure', async () => {
    fetchMock.mockRejectedValue(new Error('timed out'));

    await expect(
      fetchWithRetry('https://x/slow', async () => 'never', {
        retryDelayMs: 0,
      }),
    ).resolves.toEqual({ failure: 'Error: timed out' });
  });
});

describe('urlFailure', () => {
  beforeEach(() => {
    global.fetch = jest.fn() as unknown as typeof fetch;
  });

  it('is null for a reachable URL, sending HEAD', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(response(200));

    await expect(urlFailure('https://x/file', 0)).resolves.toBeNull();
    expect((global.fetch as jest.Mock).mock.calls[0][1].method).toBe('HEAD');
  });

  it('is the failure reason otherwise', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(response(503));

    await expect(urlFailure('https://x/file', 0)).resolves.toBe('HTTP 503');
  });
});
