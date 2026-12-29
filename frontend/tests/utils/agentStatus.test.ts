import { AgentMap } from '../../constants/agent';
import { AgentConfig } from '../../types/Agent';
import {
  getAgentListRank,
  getSidebarTab,
  isLegacyTagShown,
} from '../../utils/agentStatus';

const makeConfig = (overrides: Partial<AgentConfig> = {}) =>
  ({ isAgentEnabled: true, ...overrides }) as AgentConfig;

const BLOCKING_FLAGS = [
  'isUnderConstruction',
  'isAddingNewBlocked',
  'isPhasedOut',
  'isFullyRetired',
] as const;

describe('isLegacyTagShown', () => {
  it('shows the tag for a legacy agent with no blocking flag', () => {
    expect(isLegacyTagShown(makeConfig({ isLegacy: true }))).toBe(true);
  });

  it('hides the tag for an agent that is not legacy', () => {
    expect(isLegacyTagShown(makeConfig())).toBe(false);
  });

  it.each(BLOCKING_FLAGS)(
    'hides the tag for a legacy agent with %s',
    (flag) => {
      expect(
        isLegacyTagShown(makeConfig({ isLegacy: true, [flag]: true })),
      ).toBe(false);
    },
  );
});

describe('getAgentListRank', () => {
  it('ranks Connect first', () => {
    expect(getAgentListRank(AgentMap.Connect, makeConfig())).toBe(0);
  });

  it('ranks a current agent after Connect', () => {
    expect(getAgentListRank(AgentMap.Polystrat, makeConfig())).toBe(1);
  });

  it('ranks a legacy agent after current agents', () => {
    expect(
      getAgentListRank(AgentMap.PredictTrader, makeConfig({ isLegacy: true })),
    ).toBe(2);
  });

  it.each(BLOCKING_FLAGS)('ranks an agent with %s last', (flag) => {
    expect(
      getAgentListRank(AgentMap.Modius, makeConfig({ [flag]: true })),
    ).toBe(3);
  });

  it.each(BLOCKING_FLAGS)('ranks a legacy agent with %s last', (flag) => {
    expect(
      getAgentListRank(
        AgentMap.Optimus,
        makeConfig({ isLegacy: true, [flag]: true }),
      ),
    ).toBe(3);
  });

  it('ranks a blocked Connect last', () => {
    expect(
      getAgentListRank(
        AgentMap.Connect,
        makeConfig({ isAddingNewBlocked: true }),
      ),
    ).toBe(3);
  });
});

describe('getSidebarTab', () => {
  it('lists Connect under Current', () => {
    expect(getSidebarTab(AgentMap.Connect, makeConfig())).toBe('current');
  });

  it('lists a new agent under Current until it is marked as legacy', () => {
    expect(getSidebarTab(AgentMap.Polystrat, makeConfig())).toBe('current');
    expect(
      getSidebarTab(AgentMap.Polystrat, makeConfig({ isLegacy: true })),
    ).toBe('legacy');
  });

  it.each(BLOCKING_FLAGS)('lists an agent with %s under Legacy', (flag) => {
    expect(getSidebarTab(AgentMap.Modius, makeConfig({ [flag]: true }))).toBe(
      'legacy',
    );
  });
});
