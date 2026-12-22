const FETCH_TIMEOUT_MS = 15_000;
const FETCH_RETRIES = 3;
const FETCH_RETRY_DELAY_MS = 2_000;

type RetryOptions = { init?: RequestInit; retryDelayMs?: number };

/** `read` of the first OK response, retried with it, or why the last try failed (an HTTP status or the error), so a 404 reads differently from a timeout. */
export const fetchWithRetry = async <T>(
  url: string,
  read: (response: Response) => Promise<T>,
  { init = {}, retryDelayMs = FETCH_RETRY_DELAY_MS }: RetryOptions = {},
): Promise<{ value: T } | { failure: string }> => {
  let failure = 'not tried';
  for (let attempt = 1; attempt <= FETCH_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.ok) return { value: await read(response) };
      failure = `HTTP ${response.status}`;
    } catch (error) {
      failure = String(error);
    }
    if (attempt < FETCH_RETRIES) {
      await new Promise((resolve) =>
        setTimeout(resolve, retryDelayMs * attempt),
      );
    }
  }
  return { failure };
};

/** Why `url` cannot be reached, or `null` when it can. */
export const urlFailure = async (
  url: string,
  retryDelayMs?: number,
): Promise<string | null> => {
  const result = await fetchWithRetry(url, async () => true, {
    init: { method: 'HEAD' },
    retryDelayMs,
  });
  return 'failure' in result ? result.failure : null;
};
