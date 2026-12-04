import { useLayoutEffect, useRef, useState } from 'react';

/** Display mode of the Pearl Wallet chain switcher. */
export type ChainTabsMode = 'names' | 'icons';

/** Picks the mode from the width the named tabs need and the width available. */
export const getChainTabsMode = (
  namedWidth: number,
  availableWidth: number,
): ChainTabsMode => (namedWidth <= availableWidth ? 'names' : 'icons');

/**
 * Measures a hidden named copy of the tabs against the row holding them.
 * The copy never changes with the mode, so the mode cannot oscillate.
 */
export const useChainTabsMode = () => {
  const rowRef = useRef<HTMLDivElement>(null);
  const namedTabsRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<ChainTabsMode>('names');

  // Layout effect, so the first paint already shows the right mode.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const namedTabs = namedTabsRef.current;
    if (!row || !namedTabs) return;

    const updateMode = () =>
      setMode(getChainTabsMode(namedTabs.offsetWidth, row.offsetWidth));
    updateMode();

    const observer = new ResizeObserver(updateMode);
    observer.observe(row);
    observer.observe(namedTabs);
    return () => observer.disconnect();
  }, []);

  return { mode, rowRef, namedTabsRef };
};
