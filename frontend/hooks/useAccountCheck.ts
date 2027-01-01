import { useEffect, useState } from 'react';

import { AccountService, AccountStatus } from '@/service/Account';
import { logToElectron } from '@/utils/electronWindow';
import { retryFor } from '@/utils/retryFor';

import { useOnlineStatusContext } from './useOnlineStatus';

const readAccountStatus = async () =>
  (await AccountService.getAccount()).status;

/** Checks the account at start and whenever the connection changes, keeping the last answer meanwhile. */
export const useAccountCheck = () => {
  const { isOnline } = useOnlineStatusContext();
  const [result, setResult] = useState<AccountStatus | 'checking' | 'failed'>(
    'checking',
  );

  useEffect(() => {
    const controller = new AbortController();
    retryFor(readAccountStatus, {
      signal: controller.signal,
      onFailedTry: (error) => logToElectron(`Account check failed: ${error}`),
    }).then(setResult, (error) => {
      logToElectron(`Account check given up: ${error}`);
      setResult((last) => (last === 'checking' ? 'failed' : last));
    });
    return () => controller.abort();
  }, [isOnline]);

  return result;
};
