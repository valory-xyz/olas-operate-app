type TemplateRelease = {
  agentType: string;
  agent_release: { repository: { owner: string; name: string } };
};

type RetirementFlags = { isAddingNewBlocked?: boolean; isPhasedOut?: boolean };

const repoKey = (owner: string, name: string) =>
  `${owner}/${name}`.toLowerCase();

const isPairList = (value: unknown): value is [string, string][] =>
  Array.isArray(value) &&
  value.every(
    (pair) =>
      Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every((part) => typeof part === 'string'),
  );

/** The `owner/name` keys, lowercase, of the repositories the pinned middleware trusts. */
export const parseMiddlewareTrustedRepos = (raw: string): Set<string> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      'print_middleware_trusted_agent_repos.py did not print JSON',
      {
        cause: error,
      },
    );
  }
  if (!isPairList(parsed)) {
    throw new Error(
      'The middleware trusted agent repos are not [owner, name] pairs',
    );
  }
  return new Set(parsed.map(([owner, name]) => repoKey(owner, name)));
};

/**
 * Each template whose repository the middleware does not trust, split by
 * whether Pearl can still create or start its agent (`untrusted`, a failure)
 * or has retired it (`retired`, never sent a create or a package change).
 */
export const compareTrustedRepos = (
  templates: TemplateRelease[],
  trusted: Set<string>,
  flags: (agentType: string) => RetirementFlags | undefined,
): { untrusted: string[]; retired: string[] } => {
  const untrusted: string[] = [];
  const retired: string[] = [];
  templates.forEach(({ agentType, agent_release: { repository } }) => {
    const key = repoKey(repository.owner, repository.name);
    if (trusted.has(key)) return;
    const agentFlags = flags(agentType);
    const isRetired = !!(
      agentFlags?.isAddingNewBlocked && agentFlags.isPhasedOut
    );
    (isRetired ? retired : untrusted).push(`${agentType}: ${key}`);
  });
  return { untrusted, retired };
};
