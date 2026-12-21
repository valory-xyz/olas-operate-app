import { AgentMap } from '../../../constants/agent';
import { SERVICE_TEMPLATES } from '../../../constants/serviceTemplates';

describe('variables the agent packages do not declare', () => {
  it.each([
    [AgentMap.Optimus, 'MECH_TOOL'],
    [AgentMap.Basius, 'MECH_TOOL'],
    [AgentMap.Modius, 'STAKING_ACTIVITY_CHECKER_CONTRACT_ADDRESS'],
    [AgentMap.Modius, 'MIN_SWAP_AMOUNT_THRESHOLD'],
    [AgentMap.Modius, 'SELECTED_STRATEGIES'],
  ])('the %s template does not set %s', (agentType, name) => {
    const template = SERVICE_TEMPLATES.find(
      (candidate) => candidate.agentType === agentType,
    );
    expect(template).toBeDefined();
    expect(template?.env_variables).not.toHaveProperty(name);
  });
});
