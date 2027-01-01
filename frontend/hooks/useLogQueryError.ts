import { useEffect } from 'react';

import { logToElectron } from '@/utils/electronWindow';

/** Logs each new error of a query to electron.log. */
export const useLogQueryError = (label: string, error: Error | null) => {
  useEffect(() => {
    if (error) logToElectron(`${label}: ${error}`);
  }, [label, error]);
};
