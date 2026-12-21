import {
  compareTrustedRepos,
  parseMiddlewareTrustedRepos,
} from '../../../scripts/js/trusted_agent_repos';

const template = (agentType: string, owner: string, name: string) => ({
  agentType,
  agent_release: { repository: { owner, name } },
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
    ['not JSON', 'nope', 'did not print JSON'],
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
        [template('trader', 'Valory-XYZ', 'Trader')],
        trusted,
        () => ({}),
      ),
    ).toEqual({ untrusted: [], retired: [] });
  });

  it('fails an untrusted agent Pearl can still create or start', () => {
    expect(
      compareTrustedRepos(
        [
          template('a', 'valory-xyz', 'new-agent'),
          template('b', 'valory-xyz', 'blocked-only'),
          template('c', 'valory-xyz', 'phased-out-only'),
        ],
        trusted,
        (agentType) =>
          ({
            a: undefined,
            b: { isAddingNewBlocked: true },
            c: { isPhasedOut: true },
          })[agentType],
      ).untrusted,
    ).toEqual([
      'a: valory-xyz/new-agent',
      'b: valory-xyz/blocked-only',
      'c: valory-xyz/phased-out-only',
    ]);
  });

  it('only lists an untrusted agent that Pearl neither creates nor starts', () => {
    expect(
      compareTrustedRepos(
        [template('memeooorr', 'valory-xyz', 'meme-ooorr')],
        trusted,
        () => ({ isAddingNewBlocked: true, isPhasedOut: true }),
      ),
    ).toEqual({ untrusted: [], retired: ['memeooorr: valory-xyz/meme-ooorr'] });
  });
});
