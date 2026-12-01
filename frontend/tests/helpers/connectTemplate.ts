/**
 * Stubs Connect's service template inside `jest.isolateModules`: it reads the
 * same token configs as other agents' guards and, loading first, would throw
 * before them.
 */
export const stubConnectTemplate = () =>
  jest.mock('../../constants/serviceTemplates/service/connect', () => ({
    CONNECT_SERVICE_TEMPLATE: { configurations: {} },
    CONNECT_USDC_CHAINS: [],
  }));
