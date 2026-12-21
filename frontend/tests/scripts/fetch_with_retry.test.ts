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

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('fetchWithRetry', () => {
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

  it('gives every attempt its own 15 s timeout, which a caller signal does not replace', async () => {
    const timeoutSpy = jest.spyOn(AbortSignal, 'timeout');
    const callerSignal = new AbortController().signal;
    fetchMock
      .mockRejectedValueOnce(new Error('x'))
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce(response(200, 'ok'));

    try {
      await fetchWithRetry('https://x/file', (r) => r.text(), {
        init: { signal: callerSignal },
        retryDelayMs: 0,
      });

      expect(timeoutSpy).toHaveBeenCalledTimes(3);
      expect(timeoutSpy).toHaveBeenCalledWith(15_000);
      [0, 1, 2].forEach((i) =>
        expect(fetchMock.mock.calls[i][1].signal).toBe(
          timeoutSpy.mock.results[i].value,
        ),
      );
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it('backs off linearly between tries and does not wait after the last one', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockResolvedValue(response(503));
      const done = jest.fn();
      fetchWithRetry('https://x/down', async () => 'never', {
        retryDelayMs: 100,
      }).then(done);

      await jest.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(99);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(199);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(3);
      await jest.advanceTimersByTimeAsync(0);
      expect(done).toHaveBeenCalledWith({ failure: 'HTTP 503' });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('urlFailure', () => {
  it('is null for a reachable URL, sending HEAD', async () => {
    fetchMock.mockResolvedValue(response(200));

    await expect(urlFailure('https://x/file', 0)).resolves.toBeNull();
    expect(fetchMock.mock.calls[0][1].method).toBe('HEAD');
  });

  it('is the failure reason otherwise', async () => {
    fetchMock.mockResolvedValue(response(503));

    await expect(urlFailure('https://x/file', 0)).resolves.toBe('HTTP 503');
  });
});
