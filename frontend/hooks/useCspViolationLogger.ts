import { useEffect } from 'react';

import { describeCspViolation } from '@/utils/contentSecurityPolicy';

/** Logs each distinct report-only CSP violation once to Pearl's logs. */
export const useCspViolationLogger = (
  logEvent: ((message: string) => void) | undefined,
) => {
  useEffect(() => {
    if (!logEvent) return;

    const logged = new Set<string>();
    const handleViolation = (event: SecurityPolicyViolationEvent) => {
      const message = describeCspViolation(event);
      if (logged.has(message)) return;
      logged.add(message);
      logEvent(message);
    };

    document.addEventListener('securitypolicyviolation', handleViolation);
    return () =>
      document.removeEventListener('securitypolicyviolation', handleViolation);
  }, [logEvent]);
};
