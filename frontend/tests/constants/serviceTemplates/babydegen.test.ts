import { AgentMap } from '../../../constants/agent';
import { SERVICE_TEMPLATES } from '../../../constants/serviceTemplates';

describe('MECH_TOOL, which neither the optimus nor the basius package declares', () => {
  it.each([AgentMap.Optimus, AgentMap.Basius])(
    'is not set by the %s template',
    (agentType) => {
      const template = SERVICE_TEMPLATES.find(
        (candidate) => candidate.agentType === agentType,
      );
      expect(template).toBeDefined();
      expect(template?.env_variables).not.toHaveProperty('MECH_TOOL');
    },
  );
});

describe('Modius variables the optimus package does not declare', () => {
  it.each([
    'STAKING_ACTIVITY_CHECKER_CONTRACT_ADDRESS',
    'MIN_SWAP_AMOUNT_THRESHOLD',
    'SELECTED_STRATEGIES',
  ])('%s is not set by the Modius template', (name) => {
    const template = SERVICE_TEMPLATES.find(
      (candidate) => candidate.agentType === AgentMap.Modius,
    );
    expect(template).toBeDefined();
    expect(template?.env_variables).not.toHaveProperty(name);
  });
});
