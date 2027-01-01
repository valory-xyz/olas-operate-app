import { useCallback, useMemo } from 'react';

import { AgentType } from '@/constants';

import { useElectronApi } from './useElectronApi';
import { useServices } from './useServices';
import { useStore } from './useStore';

export const useIsInitiallyFunded = () => {
  const { storeState } = useStore();
  const electronApi = useElectronApi();
  const { services, selectedAgentType, selectedServiceConfigId } =
    useServices();

  /** An Agent Safe exists only once the agent was set up, even if the record is lost. */
  const hasAgentSafe = useCallback(
    (serviceConfigId: string) => {
      const service = services?.find(
        ({ service_config_id }) => service_config_id === serviceConfigId,
      );
      return !!service?.chain_configs?.[service.home_chain]?.chain_data
        ?.multisig;
    },
    [services],
  );

  const isInitialFunded = useMemo(() => {
    if (!storeState || !selectedServiceConfigId) return;
    if (hasAgentSafe(selectedServiceConfigId)) return true;
    const stored = storeState[selectedAgentType]?.isInitialFunded;
    // We can't handle boolean before the one-time migration
    if (typeof stored === 'boolean') return;
    // If the service has no entry in the record, it hasn't been funded yet
    return stored?.[selectedServiceConfigId] ?? false;
  }, [storeState, selectedAgentType, selectedServiceConfigId, hasAgentSafe]);

  const setIsInitiallyFunded = useCallback(() => {
    if (!selectedServiceConfigId) return;

    const current = storeState?.[selectedAgentType]?.isInitialFunded;
    const existing =
      typeof current === 'object' && current !== null ? current : {};
    // A write changes storeState and so this callback; repeating it would loop effects that call it.
    if (existing[selectedServiceConfigId] === true) return;

    electronApi.store?.set?.(`${selectedAgentType}.isInitialFunded`, {
      ...existing,
      [selectedServiceConfigId]: true,
    });
  }, [
    electronApi.store,
    selectedAgentType,
    selectedServiceConfigId,
    storeState,
  ]);

  /**
   * Mark a freshly created service as not initially funded so downstream
   * `isInitialFunded === false` checks (e.g. UnfinishedSetupAlert visibility)
   * are truthy instead of undefined.
   */
  const markServiceAsNotInitiallyFunded = useCallback(
    (serviceConfigId: string) => {
      const current = storeState?.[selectedAgentType]?.isInitialFunded;
      const existing =
        typeof current === 'object' && current !== null ? current : {};

      electronApi.store?.set?.(`${selectedAgentType}.isInitialFunded`, {
        ...existing,
        [serviceConfigId]: false,
      });
    },
    [electronApi.store, selectedAgentType, storeState],
  );

  /** Mark one instance's setup complete, whichever instance is selected. */
  const setInstanceInitiallyFunded = useCallback(
    (serviceConfigId: string, agentType: AgentType) => {
      const current = storeState?.[agentType]?.isInitialFunded;
      // A legacy boolean is converted by its own migration; never write over it.
      if (typeof current === 'boolean') return;
      if (current?.[serviceConfigId] === true) return;
      // A per-id key, so writes for several instances of one agent type do
      // not overwrite each other before the store state catches up.
      electronApi.store?.set?.(
        `${agentType}.isInitialFunded.${serviceConfigId}`,
        true,
      );
    },
    [electronApi.store, storeState],
  );

  /** Check if a specific instance is initially funded */
  const isInstanceInitiallyFunded = useCallback(
    (serviceConfigId: string, agentType: AgentType) => {
      if (hasAgentSafe(serviceConfigId)) return true;
      const stored = storeState?.[agentType]?.isInitialFunded;
      if (stored === undefined) return false;
      // Legacy boolean: treat as-is until migration converts to per-service record
      if (typeof stored === 'boolean') return stored;
      return stored[serviceConfigId] ?? false;
    },
    [storeState, hasAgentSafe],
  );

  return {
    isInitialFunded,
    setIsInitiallyFunded,
    setInstanceInitiallyFunded,
    markServiceAsNotInitiallyFunded,
    isInstanceInitiallyFunded,
  };
};
