const loggedKeys = new Set<string>();

/** Logs an error the first time its key is seen, so a poll doesn't repeat it. */
export const logErrorOnce = (key: string, ...args: unknown[]) => {
  if (loggedKeys.has(key)) return;
  loggedKeys.add(key);
  console.error(...args);
};
