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
