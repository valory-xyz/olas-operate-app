import { getWindowFn } from './electronWindow';

const loggedKeys = new Set<string>();

const asText = (arg: unknown) =>
  typeof arg === 'string' ? arg : JSON.stringify(arg);

/**
 * Logs an error the first time its key is seen, so a poll doesn't repeat it,
 * to the console and to electron.log, which support tickets carry.
 */
export const logErrorOnce = (key: string, ...args: unknown[]) => {
  if (loggedKeys.has(key)) return;
  loggedKeys.add(key);
  console.error(...args);
  getWindowFn<(message: string) => void>('logEvent')?.(
    args.map(asText).join(' '),
  );
};

/** Forgets every logged key; for tests, so each starts unlogged. */
export const resetLoggedErrors = () => loggedKeys.clear();
