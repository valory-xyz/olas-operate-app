import { useQuery } from '@tanstack/react-query';

import { ConnectSettingsResult } from '@/types';

import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';

const CONNECT_SETTINGS_QUERY_KEY = 'connectSettings';

/**
 * The running Connect instance's coding tool and minutes per run, read from
 * its `GET /settings` through the Electron main process (Connect enables no
 * CORS). Fetched only while `isEnabled`, and afresh each time it turns on.
 */
export const useConnectSettings = (isEnabled: boolean) => {
  const { selectedService } = useServices();
  const { connect } = useElectronApi();
  const serviceConfigId = selectedService?.service_config_id;

  return useQuery({
    queryKey: [CONNECT_SETTINGS_QUERY_KEY, serviceConfigId],
    queryFn: (): Promise<ConnectSettingsResult> =>
      connect?.getSettings?.() ?? Promise.resolve({ reachable: false }),
    enabled: isEnabled && Boolean(serviceConfigId),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
};
