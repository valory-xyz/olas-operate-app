/** Checks that the pinned middleware trusts the repository of every agent Pearl can still create or start. */
import { runMiddlewarePrinter } from './middleware_printer';

const main = async () => {
  // Through the barrel first, as the app loads it, so the templates' import cycle is entered from the right end.
  await import('../../frontend/constants');
  const { SERVICE_TEMPLATES } = await import(
    '../../frontend/constants/serviceTemplates'
  );
  const { AGENT_CONFIG } = await import('../../frontend/config/agents');
  const {
    compareTrustedRepos,
    parseMiddlewareTrustedRepos,
    TRUSTED_REPOS_PRINTER,
  } = await import('./trusted_agent_repos');

  const { untrusted, retired } = compareTrustedRepos(
    SERVICE_TEMPLATES,
    parseMiddlewareTrustedRepos(runMiddlewarePrinter(TRUSTED_REPOS_PRINTER)),
    (agentType) => AGENT_CONFIG[agentType],
  );
  retired.forEach((entry) =>
    console.log(`Not trusted, but retired in Pearl: ${entry}`),
  );
  if (untrusted.length > 0) {
    throw new Error(
      [
        'The pinned middleware does not trust these agents, which Pearl can still create or start:',
        ...untrusted,
      ].join('\n'),
    );
  }
  console.log(
    'The pinned middleware trusts every agent Pearl can still create or start.',
  );
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
