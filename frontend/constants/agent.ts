export const AgentMap = {
  PredictTrader: 'trader',
  AgentsFun: 'memeooorr',
  Modius: 'modius',
  Optimus: 'optimus',
  Basius: 'basius',
  PettAi: 'pett_ai',
  Polystrat: 'polymarket_trader',
  Connect: 'connect',
} as const;

export type AgentType = (typeof AgentMap)[keyof typeof AgentMap];

/** Shown for an unreadable agent Pearl has no record of. */
export const UNKNOWN_AGENT_NAME = 'Unknown agent';
