import { get } from 'lodash';

/**
 * A function off `window.electronAPI` by its dotted path (e.g. `store.set`).
 * When it is missing: `undefined` if `silent`, else a throw.
 */
export const getElectronApiFunction = (path: string, silent = false) => {
  if (typeof window === 'undefined') return;

  const fn = get(window, `electronAPI.${path}`);
  if (!fn || typeof fn !== 'function') {
    if (silent) return undefined;
    throw new Error(`Function ${path} not found in window.electronAPI`);
  }

  return fn;
};
