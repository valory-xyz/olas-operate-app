import {
  compareTrustedRepos,
  parseMiddlewareTrustedRepos,
} from '../../../scripts/js/trusted_agent_repos';
import { AgentMap, AgentType } from '../../constants/agent';
import { AgentConfig } from '../../types/Agent';
import { makeAgentRelease } from '../helpers/factories';

const template = (agentType: AgentType, owner: string, name: string) => ({
  agentType,
  agent_release: makeAgentRelease({ owner, name }),
});

describe('parseMiddlewareTrustedRepos', () => {
  it('reads [owner, name] pairs as lowercase owner/name keys', () => {
    expect(
      parseMiddlewareTrustedRepos(
        '[["valory-xyz", "trader"], ["Valory-XYZ", "Optimus"]]',
      ),
    ).toEqual(new Set(['valory-xyz/trader', 'valory-xyz/optimus']));
  });

  it.each([
    [
      'not JSON',
      'nope',
      'print_middleware_trusted_agent_repos.py did not print JSON',
    ],
    ['an object', '{"valory-xyz": "trader"}', 'not [owner, name] pairs'],
    ['a short pair', '[["valory-xyz"]]', 'not [owner, name] pairs'],
    ['a non-string part', '[["valory-xyz", 1]]', 'not [owner, name] pairs'],
  ])('refuses %s', (_, raw, message) => {
    expect(() => parseMiddlewareTrustedRepos(raw)).toThrow(message);
  });
});

describe('compareTrustedRepos', () => {
  const trusted = new Set(['valory-xyz/trader']);

  it('accepts a trusted repository whatever its case', () => {
    expect(
      compareTrustedRepos(
        [template(AgentMap.PredictTrader, 'Valory-XYZ', 'Trader')],
        trusted,
        () => ({}),
      ),
    ).toEqual({ untrusted: [], retired: [] });
  });

  it('fails an untrusted agent Pearl can still create or start', () => {
    const flags: Partial<Record<AgentType, Partial<AgentConfig>>> = {
      [AgentMap.Modius]: { isAddingNewBlocked: true },
      [AgentMap.Basius]: { isPhasedOut: true },
    };
    expect(
      compareTrustedRepos(
        [
          template(AgentMap.Optimus, 'valory-xyz', 'new-agent'),
          template(AgentMap.Modius, 'valory-xyz', 'blocked-only'),
          template(AgentMap.Basius, 'valory-xyz', 'phased-out-only'),
        ],
        trusted,
        (agentType) => flags[agentType],
      ).untrusted,
    ).toEqual([
      'optimus: valory-xyz/new-agent',
      'modius: valory-xyz/blocked-only',
      'basius: valory-xyz/phased-out-only',
    ]);
  });

  it('only lists an untrusted agent that Pearl neither creates nor starts', () => {
    expect(
      compareTrustedRepos(
        [template(AgentMap.AgentsFun, 'valory-xyz', 'meme-ooorr')],
        trusted,
        () => ({ isAddingNewBlocked: true, isPhasedOut: true }),
      ),
    ).toEqual({ untrusted: [], retired: ['memeooorr: valory-xyz/meme-ooorr'] });
  });
});
