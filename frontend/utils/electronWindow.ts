import { get } from 'lodash';

/** A function off `window.electronAPI` by its dotted path (e.g. `store.set`). */
export const getElectronApiFunction = (path: string, silent = false) => {
  if (typeof window === 'undefined') return;

  const fn = get(window, `electronAPI.${path}`);
  if (!fn || typeof fn !== 'function') {
    if (silent) return undefined;
    throw new Error(`Function ${path} not found in window.electronAPI`);
  }

  return fn;
};

/** `getElectronApiFunction`, typed, and `undefined` when missing. */
export const findElectronApiFunction = <T>(path: string) =>
  getElectronApiFunction(path, true) as T | undefined;
