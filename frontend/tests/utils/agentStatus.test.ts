import { AgentMap } from "../../constants/agent";
import { AgentConfig } from "../../types/Agent";
import {
  AGENT_LIST_RANK,
  getAgentListRank,
  isLegacyTagShown,
} from "../../utils/agentStatus";

const makeConfig = (overrides: Partial<AgentConfig> = {}) =>
  ({ isAgentEnabled: true, ...overrides }) as AgentConfig;

const BLOCKING_FLAGS = [
  "isUnderConstruction",
  "isAddingNewBlocked",
  "isPhasedOut",
  "isFullyRetired",
] as const;

describe("isLegacyTagShown", () => {
  it("shows the tag for a legacy agent with no blocking flag", () => {
    expect(isLegacyTagShown(makeConfig({ isLegacy: true }))).toBe(true);
  });

  it("hides the tag for an agent that is not legacy", () => {
    expect(isLegacyTagShown(makeConfig())).toBe(false);
  });

  it.each(BLOCKING_FLAGS)(
    "hides the tag for a legacy agent with %s",
    (flag) => {
      expect(
        isLegacyTagShown(makeConfig({ isLegacy: true, [flag]: true })),
      ).toBe(false);
    },
  );
});

describe("getAgentListRank", () => {
  it("ranks Connect first", () => {
    expect(getAgentListRank(AgentMap.Connect, makeConfig())).toBe(
      AGENT_LIST_RANK.Connect,
    );
  });

  it("ranks a current agent after Connect", () => {
    expect(getAgentListRank(AgentMap.Polystrat, makeConfig())).toBe(
      AGENT_LIST_RANK.Current,
    );
  });

  it("ranks a legacy agent after current agents", () => {
    expect(
      getAgentListRank(AgentMap.PredictTrader, makeConfig({ isLegacy: true })),
    ).toBe(AGENT_LIST_RANK.Legacy);
  });

  it.each(BLOCKING_FLAGS)("ranks an agent with %s last", (flag) => {
    expect(
      getAgentListRank(AgentMap.Modius, makeConfig({ [flag]: true })),
    ).toBe(AGENT_LIST_RANK.Blocked);
  });

  it.each(BLOCKING_FLAGS)("ranks a legacy agent with %s last", (flag) => {
    expect(
      getAgentListRank(
        AgentMap.Optimus,
        makeConfig({ isLegacy: true, [flag]: true }),
      ),
    ).toBe(AGENT_LIST_RANK.Blocked);
  });

  it("ranks a blocked Connect last", () => {
    expect(
      getAgentListRank(
        AgentMap.Connect,
        makeConfig({ isAddingNewBlocked: true }),
      ),
    ).toBe(AGENT_LIST_RANK.Blocked);
  });
});
