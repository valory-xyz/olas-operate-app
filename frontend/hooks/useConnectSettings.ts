import { useQuery } from '@tanstack/react-query';

import { REACT_QUERY_KEYS } from '@/constants';
import { ConnectSettingsResult } from '@/types';
import { narrowConnectSettingsResult } from '@/utils/connectBridge';
import { logErrorOnce } from '@/utils/logOnce';

import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';

export const useConnectSettings = (isEnabled: boolean) => {
  const { selectedService } = useServices();
  const { connect } = useElectronApi();
  const serviceConfigId = selectedService?.service_config_id;

  return useQuery({
    queryKey: REACT_QUERY_KEYS.CONNECT_SETTINGS_KEY(serviceConfigId),
    queryFn: async (): Promise<ConnectSettingsResult> => {
      const raw = await connect?.getSettings?.().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        logErrorOnce(
          `connect-settings-invoke:${serviceConfigId}:${message}`,
          `Connect settings IPC failed for ${serviceConfigId}:`,
          message,
        );
        return undefined;
      });
      return narrowConnectSettingsResult(raw ?? { reachable: false });
    },
    enabled: isEnabled && Boolean(serviceConfigId),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
};
