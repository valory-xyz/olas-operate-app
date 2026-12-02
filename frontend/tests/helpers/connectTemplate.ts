/** Stops Connect's template from throwing first when a guard test empties a shared token config. */
export const stubConnectTemplate = () =>
  jest.mock('../../constants/serviceTemplates/service/connect', () => ({
    CONNECT_SERVICE_TEMPLATE: { configurations: {} },
    CONNECT_USDC_AGENT_CHAIN_IDS: [],
  }));

/** `jest.mock` inside `isolateModules` registers globally; undo it for later tests. */
export const unstubGuardMocks = () => {
  jest.unmock('../../config/tokens');
  jest.unmock('../../constants/serviceTemplates/service/connect');
};
