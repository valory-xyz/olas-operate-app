import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from 'react';

type AutoRunHold = {
  isHeld: () => boolean;
  /** Runs one start or stop attempt, so that `hold` can wait for it. */
  trackAttempt: <T>(attempt: () => Promise<T>) => Promise<T>;
  /** Blocks Auto-run at once; resolves with the release when a running attempt ends. */
  hold: () => Promise<() => void>;
};

const AutoRunHoldContext = createContext<AutoRunHold>({
  isHeld: () => false,
  trackAttempt: (attempt) => attempt(),
  hold: async () => () => {},
});

/** Kept in memory only, so a reload can't leave Auto-run blocked. */
export const AutoRunHoldProvider = ({ children }: PropsWithChildren) => {
  const holdCountRef = useRef(0);
  const attemptsRef = useRef(new Set<Promise<unknown>>());

  const isHeld = useCallback(() => holdCountRef.current > 0, []);

  const trackAttempt = useCallback(
    async <T,>(attempt: () => Promise<T>): Promise<T> => {
      const running = attempt();
      attemptsRef.current.add(running);
      try {
        return await running;
      } finally {
        attemptsRef.current.delete(running);
      }
    },
    [],
  );

  const hold = useCallback(async () => {
    holdCountRef.current += 1;
    let isReleased = false;
    await Promise.allSettled([...attemptsRef.current]);
    return () => {
      if (isReleased) return;
      isReleased = true;
      holdCountRef.current -= 1;
    };
  }, []);

  const value = useMemo(
    () => ({ isHeld, trackAttempt, hold }),
    [isHeld, trackAttempt, hold],
  );

  return (
    <AutoRunHoldContext.Provider value={value}>
      {children}
    </AutoRunHoldContext.Provider>
  );
};

export const useAutoRunHold = () => useContext(AutoRunHoldContext);
export type { AutoRunHold };
