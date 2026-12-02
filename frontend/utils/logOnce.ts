import { getElectronApiFunction } from './electronWindow';

const loggedKeys = new Set<string>();

const asText = (arg: unknown) =>
  typeof arg === 'string' ? arg : JSON.stringify(arg);

/** Logs an error to the console and electron.log the first time its key is seen. */
export const logErrorOnce = (key: string, ...args: unknown[]) => {
  if (loggedKeys.has(key)) return;
  loggedKeys.add(key);
  console.error(...args);
  const logEvent = getElectronApiFunction('logEvent', true) as
    | ((message: string) => void)
    | undefined;
  logEvent?.(args.map(asText).join(' '));
};

/** Forgets every logged key; for tests, so each starts unlogged. */
export const resetLoggedErrors = () => loggedKeys.clear();
