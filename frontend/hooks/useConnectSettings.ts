import { useQuery } from '@tanstack/react-query';

import { REACT_QUERY_KEYS } from '@/constants';
import { ConnectSettingsResult } from '@/types';
import {
  callConnectBridge,
  narrowConnectSettingsResult,
} from '@/utils/connectBridge';

import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';

export const useConnectSettings = (isEnabled: boolean) => {
  const { selectedService } = useServices();
  const { connect } = useElectronApi();
  const serviceConfigId = selectedService?.service_config_id;

  return useQuery({
    queryKey: REACT_QUERY_KEYS.CONNECT_SETTINGS_KEY(serviceConfigId),
    queryFn: async (): Promise<ConnectSettingsResult> => {
      const raw = await callConnectBridge(
        connect?.getSettings,
        'Connect settings',
        serviceConfigId,
      );
      return narrowConnectSettingsResult(raw ?? { reachable: false });
    },
    enabled: isEnabled && Boolean(serviceConfigId),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
};
