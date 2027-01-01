import { ONE_SECOND_INTERVAL, THIRTY_SECONDS_INTERVAL } from '@/constants';

type RetryOptions = {
  limitMs?: number;
  delayMs?: number;
  /** Stops the retries; the promise then never settles. */
  signal: AbortSignal;
  onFailedTry: (error: unknown) => void;
};

/** Calls `attempt` until it succeeds; rejects after `limitMs`, also when a try hangs. */
export const retryFor = <T>(
  attempt: () => Promise<T>,
  {
    limitMs = THIRTY_SECONDS_INTERVAL,
    delayMs = 3 * ONE_SECOND_INTERVAL,
    signal,
    onFailedTry,
  }: RetryOptions,
) =>
  new Promise<T>((resolve, reject) => {
    let isOver = false;
    let delay: ReturnType<typeof setTimeout>;

    const end = () => {
      isOver = true;
      clearTimeout(limit);
      clearTimeout(delay);
    };
    const limit = setTimeout(() => {
      end();
      reject(new Error(`No success within ${limitMs} ms`));
    }, limitMs);
    signal.addEventListener('abort', end, { once: true });

    const tryOnce = () => {
      attempt().then(
        (value) => {
          if (isOver) return;
          end();
          resolve(value);
        },
        (error: unknown) => {
          if (isOver) return;
          onFailedTry(error);
          delay = setTimeout(tryOnce, delayMs);
        },
      );
    };
    tryOnce();
  });
