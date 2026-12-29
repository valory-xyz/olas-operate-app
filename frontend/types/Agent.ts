import { TokenSymbol } from '@/config/tokens';
import {
  AgentType,
  EvmChainId,
  MiddlewareDeploymentStatus,
  StakingProgramId,
  SupportedMiddlewareChain,
} from '@/constants';
import { AgentsFunBaseService } from '@/service/agents/AgentsFunBase';
import { BasiusService } from '@/service/agents/Basius';
import { ConnectService } from '@/service/agents/Connect';
import { ModiusService } from '@/service/agents/Modius';
import { OptimismService } from '@/service/agents/Optimism';
import { PredictTraderService } from '@/service/agents/PredictTrader';

type ServiceApi =
  | typeof PredictTraderService
  | typeof ModiusService
  | typeof OptimismService
  | typeof BasiusService
  | typeof AgentsFunBaseService
  | typeof ConnectService;

type NeedsOpenProfileEachAgentRun = {
  /** Whether the agent requires opening profile first before showing performance metrics */
  needsOpenProfileEachAgentRun: true;
  /** Custom message to show when agent requires to open profile after run */
  needsOpenProfileEachAgentRunAlert: {
    title: string;
    message: string;
  };
};

type DoesNotNeedOpenProfileEachAgentRun = {
  needsOpenProfileEachAgentRun?: undefined;
  needsOpenProfileEachAgentRunAlert?: never;
};

type needsOpenProfileEachAgentRun =
  | NeedsOpenProfileEachAgentRun
  | DoesNotNeedOpenProfileEachAgentRun;

export type AgentConfig = {
  name: string;
  evmHomeChainId: EvmChainId;
  middlewareHomeChainId: SupportedMiddlewareChain;
  /**
   * Chains this agent can run on. Present only for multi-chain agents (e.g.
   * Connect, one instance per chain). When set, service grouping matches any
   * instance whose `home_chain` is in this list (see `matchesAgentConfig`);
   * when absent, the agent is single-chain and matches `middlewareHomeChainId`.
   */
  supportedChains?: EvmChainId[];
  agentIds: number[];
  defaultStakingProgramId: StakingProgramId;
  additionalRequirements?: Partial<
    Record<EvmChainId, Partial<Record<TokenSymbol, number>>>
  >;
  serviceApi: ServiceApi;
  displayName: string;
  description: string;
  /** Adds under construction tab above card */
  isUnderConstruction?: boolean;
  /**
   * Blocks creation of new instances while keeping existing instances fully
   * functional (sidebar, staking, auto-run continue working).
   */
  isAddingNewBlocked?: boolean;
  /** Human-readable shutdown date for deprecation banner, e.g. 'June 15, 2026' */
  shutdownDate?: string;
  /**
   * Retirement stage 1 of 2: the agent can no longer run. Blocks running
   * existing instances (Start disabled, excluded from auto-run, no new-epoch
   * nudges) and shows a "phased out — you can still withdraw" alert, but the
   * agent is still listed on the selection screen as decommissioned. Keep
   * `isAgentEnabled: true` so the instance stays in the sidebar and the
   * withdraw flow remains reachable. Distinct from `shutdownDate` (sunsetting —
   * still runs until the date).
   */
  isPhasedOut?: boolean;
  /**
   * Retirement stage 2 of 2: the agent is also hidden from the "Select Your
   * Agent" screen and from AVAILABLE_FOR_ADDING_AGENTS. Purely presentational —
   * it must be set alongside `isPhasedOut` (which does the run-blocking) and
   * `isAgentEnabled: true` (which keeps existing instances in the sidebar and
   * the Withdraw flow reachable). An invariant test in
   * tests/config/agents.test.ts enforces the stacking.
   */
  isFullyRetired?: boolean;
  /** Renders a "Beta" tag next to the agent name (agent selection + sidebar) */
  isBeta?: boolean;
  /** Renders a "Legacy" tag (agent selection + agent page header) and lists it in the sidebar's Legacy tab */
  isLegacy?: boolean;
  /**
   * Keeps the agent's instances out of the auto-run rotation (never
   * auto-included; the include button is disabled). Manual start still works.
   */
  isExcludedFromAutoRun?: boolean;
  /** Whether the agent is enabled and can be shown in the UI */
  isAgentEnabled: boolean;
  /** If agent is enabled but not yet available to use */
  isComingSoon?: boolean;
  /**
   * Whether the agent requires setup before it can be used.
   * (e.g. Persona for agentsFun)
   */
  requiresSetup: boolean;
  /** A prestart check that couldn't finish (`error`) blocks this agent's start. */
  hasPrestartCheck: boolean;
  /**
   * Enables feature of agents paying for api keys usage
   * instead of asking users to manually provide them
   **/
  isX402Enabled: boolean;
  /**
   * Whether the chat UI requires an API key (either via x402 or agent form)
   */
  doesChatUiRequireApiKey: boolean;
  /** Whether the agent has external funds available (eg. agent invests funds) */
  hasExternalFunds: boolean;
  category?: 'Prediction Markets' | 'DeFi';
  /** Default agent behavior that can be configurable via chat UI
   * Used for agent performance until latest value is provided by agent
   */
  defaultBehavior?: string;
  servicePublicId: string;
  /** Whether the agent is geo-location restricted */
  isGeoLocationRestricted?: boolean;
  /**
   * Temporarily hides performance metrics and shows an
   * "unavailable in this app version" banner instead. Set while the agent's
   * subgraph is not yet indexed (e.g. Polystrat on the new Safe structure);
   * remove or set to false to restore the metrics view.
   */
  arePerformanceMetricsUnavailable?: boolean;
  /**
   * ERC20 tokens (beyond native + OLAS) to display and track for this agent.
   * Use a flat list for single-chain agents. For multi-chain agents (e.g.
   * Connect, one instance per chain) use a per-chain map so a token isn't shown
   * on a chain that doesn't use it — e.g. Connect uses USDC on Polygon but not
   * on Gnosis, which also defines USDC in its token config.
   */
  erc20Tokens?: TokenSymbol[] | Partial<Record<EvmChainId, TokenSymbol[]>>;
  /** Always stakes. Use isStakingAvailable to ask whether an instance can. */
  hasStaking: boolean;
  /** Whether the agent has performance metrics (shows the main-page Performance section). */
  hasPerformance: boolean;
  /** Shows the agent chat Overview (header, feed, chat input) instead of today's sections. */
  hasAgentChat?: boolean;
  /** Can be started while evicted inside its minimum staking period. */
  canRunWhileEvicted?: boolean;
  /** Chains where an agent defaulting to no_staking may stake. */
  stakingChains?: EvmChainId[];
  /** Auto-Run gives it minutes per run and skips staking checks, even when staked. */
  runsOnMinutesPerRun?: boolean;
  /** Its activity goal can report `no_markets_left`, which decides done before the KPI. */
  canReportNoMarketsLeft?: boolean;
} & needsOpenProfileEachAgentRun;

type AgentPerformanceMetric = {
  name: string;
  is_primary: boolean;
  value: string;
  description?: string;
};

/**
 * Activity-goal block an agent writes into its `agent_performance.json`.
 * Times are unix seconds; `period_start` is the staking epoch's
 * `tsCheckpoint` for staking agents and the run-window start for Connect.
 */
export type ActivityGoal = {
  unit: 'trades' | 'rounds' | 'minutes';
  target: number;
  progress: number;
  is_met: boolean;
  period_start: number;
  last_met_at: number | null;
  updated_at: number;
  /** Omenstrat found nothing left to try or redeem in this epoch; absent on older builds. */
  no_markets_left?: boolean;
};

export type AgentPerformance = {
  timestamp: number | null;
  metrics: AgentPerformanceMetric[];
  last_activity: null;
  agent_behavior: string | null;
  /** Absent on older agent builds; parse with `parseActivityGoal` before use. */
  activity_goal?: unknown;
};

type DeployedNodes = {
  agent: string[];
  tendermint: string[];
};

type RoundsInfo = Record<
  string,
  {
    name: string;
    description: string;
    transitions: Record<string, string>;
  }
>;

/** A problem an agent reports for display; Pearl never branches on `code`. */
export type AgentIssue = {
  code: string;
  title: string;
  description: string;
  /** Unix seconds; only in the agent's `/healthcheck`. */
  since?: number;
};

/** Result of `GET /api/v2/service/{id}/prestart_check`. */
export type PrestartCheckResult =
  | { status: 'failed'; issues: AgentIssue[] }
  | { status: 'error'; issues: [] }
  | { status: 'passed' | 'not_supported'; issues: [] };

type AgentHealthCheck = {
  /** Absent `issues` means the agent doesn't report them, not that none exist. */
  agent_health: Record<string, unknown> & { issues?: AgentIssue[] };
  is_healthy: boolean;
  is_tm_healthy: boolean;
  is_transitioning_fast: boolean;
  period: number;
  reset_pause_duration: number;
  rounds: string[];
  rounds_info?: RoundsInfo;
  seconds_since_last_transition: number;
};

/**
 * Why the middleware does not consider the agent process alive.
 *
 * `null` when `is_alive` is true. Frozen vocabulary — see the middleware's
 * `GET /api/v2/services/deployment` contract.
 */
export type AgentLivenessReason =
  | 'agent_process_exited'
  | 'agent_reported_unhealthy'
  | 'agent_unresponsive'
  | 'evicted_cannot_restake'
  | 'not_monitored';

/**
 * Whether the agent *process* is alive, as opposed to `ServiceDeployment.status`,
 * which records the last deployment transition the middleware performed — a
 * crash-looping agent stays `DEPLOYED` while its process is dead.
 *
 * Narrowed to the fields Pearl reads. The response also carries
 * `last_checked_at`, and `healthcheck` gains `age_seconds` — deliberately
 * omitted until something renders them, so the type cannot drift on fields
 * nobody checks. Re-verify
 * the shape on every `olas-operate-middleware` pin bump in `pyproject.toml`.
 */
export type AgentLiveness = {
  is_alive: boolean;
  reason: AgentLivenessReason | null;
  /**
   * Failed probes since the last successful one.
   *
   * Load-bearing: `is_alive` flips false on the *first* failed probe, while
   * the middleware's own health checker tolerates 60 consecutive failures
   * before it believes the agent is gone. Without this counter a single blip
   * — or an agent still answering HTTP 425 while it starts up — reads as a
   * dead agent.
   */
  consecutive_failures: number;
  /**
   * Unix seconds of the last healthy probe; null until the first one since
   * this start. A user or API start or stop drops the record (the health
   * checker's forced restart keeps it), and failed probes never clear it. An
   * agent that answers `is_healthy: false` leaves it null too; see
   * `context/agentAnsweredLatch.ts`.
   */
  last_healthy_at: number | null;
  /**
   * Restarts the middleware's health checker attempted since the last
   * successful probe; resets to 0 on the next one.
   */
  restarts_since_last_healthy: number;
};

export type ServiceDeployment = {
  status: MiddlewareDeploymentStatus;
  nodes: DeployedNodes;
  healthcheck: AgentHealthCheck;
  /**
   * Whether the agent process is actually alive, as opposed to `status`, which
   * is the middleware's record of the last deployment transition it performed.
   *
   * Optional: Pearl ships against older middleware builds that do not send it.
   * A missing object means "unknown", never "not alive" — reading it the other
   * way would show "Agent is not running" for every healthy agent.
   */
  agent_liveness?: AgentLiveness;
};

export type AgentInstance = {
  serviceConfigId: string;
  name: string;
  tokenId?: number;
  agentType: AgentType;
};
