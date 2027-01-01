import { useEffect } from 'react';

import { logToElectron } from '@/utils/electronWindow';

export const useLogQueryError = (label: string, error: Error | null) => {
  useEffect(() => {
    if (error) logToElectron(`${label}: ${error}`);
  }, [label, error]);
};
