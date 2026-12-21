import type { AgentType } from '../../frontend/constants/agent';
import type { AgentConfig } from '../../frontend/types/Agent';
import type { ServiceTemplate } from '../../frontend/types/Service';
import { parseMiddlewarePrinterJson } from './middleware_printer';

export const TRUSTED_REPOS_PRINTER = 'print_middleware_trusted_agent_repos.py';

type TemplateRelease = Pick<ServiceTemplate, 'agentType' | 'agent_release'>;
type RetirementFlags = Pick<AgentConfig, 'isAddingNewBlocked' | 'isPhasedOut'>;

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
  const parsed = parseMiddlewarePrinterJson(TRUSTED_REPOS_PRINTER, raw);
  if (!isPairList(parsed)) {
    throw new Error(
      'The middleware trusted agent repos are not [owner, name] pairs',
    );
  }
  return new Set(parsed.map(([owner, name]) => repoKey(owner, name)));
};

/** Untrusted template repos, split by whether Pearl has retired the agent (adding new blocked and phased out). */
export const compareTrustedRepos = (
  templates: TemplateRelease[],
  trusted: Set<string>,
  flags: (agentType: AgentType) => RetirementFlags | undefined,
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
