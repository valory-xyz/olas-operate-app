import { useEffect } from 'react';

import {
  CspViolation,
  describeCspViolation,
  EARLY_CSP_VIOLATIONS_KEY,
} from '@/utils/contentSecurityPolicy';
import { logOnce } from '@/utils/logOnce';

type WindowWithEarlyViolations = Window & {
  [EARLY_CSP_VIOLATIONS_KEY]?: CspViolation[];
};

/** Logs each distinct report-only CSP violation once to electron.log, including those raised before mount. */
export const useCspViolationLogger = () => {
  useEffect(() => {
    const pageWindow = window as WindowWithEarlyViolations;
    const early = pageWindow[EARLY_CSP_VIOLATIONS_KEY] ?? [];
    // From here this listener takes over; the early collector stops buffering.
    pageWindow[EARLY_CSP_VIOLATIONS_KEY] = undefined;
    early.forEach((violation) => logOnce(describeCspViolation(violation)));

    const handleViolation = (event: SecurityPolicyViolationEvent) =>
      logOnce(describeCspViolation(event));

    document.addEventListener('securitypolicyviolation', handleViolation);
    return () =>
      document.removeEventListener('securitypolicyviolation', handleViolation);
  }, []);
};
