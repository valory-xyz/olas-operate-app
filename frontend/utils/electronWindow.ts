import { get } from 'lodash';

/** Resolve a function off window.electronAPI, or undefined if unavailable. */
export const getWindowFn = <T>(path: string): T | undefined => {
  if (typeof window === 'undefined') return undefined;
  const fn = get(window, `electronAPI.${path}`);
  return typeof fn === 'function' ? (fn as T) : undefined;
};
