import { ConnectHarness } from '@/types/ConnectSession';

/** What Connect's settings call each harness, for every place Pearl names one. */
export const CONNECT_HARNESS_LABELS: Record<ConnectHarness, string> = {
  claude_code_desktop: 'Claude Desktop',
  claude_code_cli: 'Claude Code CLI',
  codex_desktop: 'Codex Desktop',
  codex_cli: 'Codex CLI',
  ocb_cli: 'OCB CLI',
};
