import { logToElectron } from './electronWindow';

const loggedKeys = new Set<string>();

/** Records `key`; true the first time it is seen. */
const isFirstTime = (key: string) => {
  if (loggedKeys.has(key)) return false;
  loggedKeys.add(key);
  return true;
};

const asText = (arg: unknown) =>
  typeof arg === 'string' ? arg : JSON.stringify(arg);

/** Logs an error to the console and electron.log the first time its key is seen. */
export const logErrorOnce = (key: string, ...args: unknown[]) => {
  if (!isFirstTime(key)) return;
  console.error(...args);
  logToElectron(args.map(asText).join(' '));
};

/** Writes `message` to electron.log the first time it is seen. */
export const logOnce = (message: string) => {
  if (isFirstTime(message)) logToElectron(message);
};

/** Forgets every logged key; for tests, so each starts unlogged. */
export const resetLoggedKeys = () => loggedKeys.clear();
