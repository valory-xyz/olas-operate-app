import { AgentMap } from '../../../constants/agent';
import { EnvProvisionMap } from '../../../constants/envVariables';
// Through the barrel, as the app loads it: importing `service/trader` first
// enters the service-template import cycle from the wrong end.
import { SERVICE_TEMPLATES } from '../../../constants/serviceTemplates';

describe('Polystrat template DISABLE_TRADING', () => {
  it('is a USER variable that defaults to "false"', () => {
    const template = SERVICE_TEMPLATES.find(
      ({ agentType }) => agentType === AgentMap.Polystrat,
    );
    expect(template?.env_variables.DISABLE_TRADING).toMatchObject({
      value: 'false',
      provision_type: EnvProvisionMap.USER,
    });
  });
});

describe('MECH_REQUEST_PRICE, which the trader package does not declare', () => {
  it.each([AgentMap.PredictTrader, AgentMap.Polystrat])(
    'is not set by the %s template',
    (agentType) => {
      const template = SERVICE_TEMPLATES.find(
        (candidate) => candidate.agentType === agentType,
      );
      expect(template).toBeDefined();
      expect(template?.env_variables).not.toHaveProperty('MECH_REQUEST_PRICE');
    },
  );
});

describe('Polystrat template release pin', () => {
  // The package hash and the runner it starts must come from one trader release.
  it('runs the agent release its service_version names', () => {
    const template = SERVICE_TEMPLATES.find(
      ({ agentType }) => agentType === AgentMap.Polystrat,
    );
    expect(template?.agent_release.repository.version).toBe(
      template?.service_version,
    );
  });
});
