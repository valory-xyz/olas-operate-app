import { useEffect } from 'react';

import { describeCspViolation } from '@/utils/contentSecurityPolicy';
import { logOnce } from '@/utils/logOnce';

/** Logs each distinct report-only CSP violation once to electron.log. */
export const useCspViolationLogger = () => {
  useEffect(() => {
    const handleViolation = (event: SecurityPolicyViolationEvent) =>
      logOnce(describeCspViolation(event));

    document.addEventListener('securitypolicyviolation', handleViolation);
    return () =>
      document.removeEventListener('securitypolicyviolation', handleViolation);
  }, []);
};
