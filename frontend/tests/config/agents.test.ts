import { partition } from 'lodash';

import {
  ACTIVE_AGENTS,
  AGENT_CONFIG,
  AVAILABLE_FOR_ADDING_AGENTS,
} from '../../config/agents';
import { STAKING_PROGRAMS } from '../../config/stakingPrograms';
import { TokenSymbolMap } from '../../config/tokens';
import { AgentMap } from '../../constants/agent';
import { EvmChainIdMap } from '../../constants/chains';
import {
  NO_STAKING_PROGRAM_ID,
  STAKING_PROGRAM_IDS,
} from '../../constants/stakingProgram';
import {
  stubConnectTemplate,
  unstubGuardMocks,
} from '../helpers/connectTemplate';

describe('AGENT_CONFIG', () => {
  it('has an entry for every agent type', () => {
    const agentTypes = Object.values(AgentMap);
    for (const agentType of agentTypes) {
      expect(AGENT_CONFIG[agentType]).toBeDefined();
    }
  });

  it.each(
    Object.entries(AGENT_CONFIG).filter(
      ([, config]) => 'isComingSoon' in config,
    ),
  )('%s.isComingSoon is a boolean', (_, config) => {
    expect(typeof config.isComingSoon).toBe('boolean');
  });

  it.each(
    Object.entries(AGENT_CONFIG).filter(
      ([, config]) => 'isUnderConstruction' in config,
    ),
  )('%s.isUnderConstruction is a boolean', (_, config) => {
    expect(typeof config.isUnderConstruction).toBe('boolean');
  });

  it.each(
    Object.entries(AGENT_CONFIG).filter(
      ([, config]) => 'doesChatUiRequireApiKey' in config,
    ),
  )('%s.doesChatUiRequireApiKey is a boolean', (_, config) => {
    expect(typeof config.doesChatUiRequireApiKey).toBe('boolean');
  });

  it.each(Object.values(AgentMap))(
    '%s has a prestart check only if it is Polystrat',
    (agentType) => {
      expect(AGENT_CONFIG[agentType].hasPrestartCheck).toBe(
        agentType === AgentMap.Polystrat,
      );
    },
  );

  it.each(
    Object.entries(AGENT_CONFIG).filter(
      ([, config]) => 'requiresSetup' in config,
    ),
  )('%s.requiresSetup is a boolean', (_, config) => {
    expect(typeof config.requiresSetup).toBe('boolean');
  });

  it.each(
    Object.entries(AGENT_CONFIG).filter(
      ([, config]) => 'isPhasedOut' in config,
    ),
  )('%s.isPhasedOut is a boolean', (_, config) => {
    expect(typeof config.isPhasedOut).toBe('boolean');
  });

  it('additionalRequirements values are finite numbers', () => {
    for (const config of Object.values(AGENT_CONFIG)) {
      if (!config.additionalRequirements) continue;

      for (const tokenRequirementsByChain of Object.values(
        config.additionalRequirements,
      )) {
        for (const requiredAmount of Object.values(tokenRequirementsByChain)) {
          expect(Number.isFinite(requiredAmount)).toBe(true);
          expect(requiredAmount).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('Connect lists USDC and pUSD on Polygon, USDG on Robinhood, USDC on the new chains and no ERC20s on Gnosis', () => {
    const connectErc20Tokens = AGENT_CONFIG[AgentMap.Connect].erc20Tokens;
    expect(connectErc20Tokens).toEqual({
      [EvmChainIdMap.Polygon]: [TokenSymbolMap.USDC, TokenSymbolMap.pUSD],
      [EvmChainIdMap.Robinhood]: [TokenSymbolMap.USDG],
      [EvmChainIdMap.Ethereum]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Celo]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Arbitrum]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Optimism]: [TokenSymbolMap.USDC],
      [EvmChainIdMap.Base]: [TokenSymbolMap.USDC],
    });
  });

  it('Connect takes part in auto-run', () => {
    expect(AGENT_CONFIG[AgentMap.Connect].isExcludedFromAutoRun).toBeFalsy();
  });

  it('Connect supports every chain with a chat mech, Ethereum included', () => {
    expect(AGENT_CONFIG[AgentMap.Connect].supportedChains).toEqual([
      EvmChainIdMap.Polygon,
      EvmChainIdMap.Gnosis,
      EvmChainIdMap.Robinhood,
      EvmChainIdMap.Ethereum,
      EvmChainIdMap.Celo,
      EvmChainIdMap.Arbitrum,
      EvmChainIdMap.Optimism,
      EvmChainIdMap.Base,
    ]);
  });

  it('Connect additionalRequirements surface the stablecoin safe amounts from the service template, and none on Gnosis', () => {
    expect(AGENT_CONFIG[AgentMap.Connect].additionalRequirements).toEqual({
      [EvmChainIdMap.Polygon]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Ethereum]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Celo]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Arbitrum]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Optimism]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Base]: { [TokenSymbolMap.USDC]: 5 },
      [EvmChainIdMap.Robinhood]: { [TokenSymbolMap.USDG]: 5 },
    });
  });

  it('Polystrat additionalRequirements surfaces pUSD safe amount from service template', () => {
    const polystratRequirements =
      AGENT_CONFIG[AgentMap.Polystrat].additionalRequirements;
    expect(
      polystratRequirements?.[EvmChainIdMap.Polygon]?.[TokenSymbolMap.pUSD],
    ).toBe(65);
  });
});

describe('AGENT_CONFIG canRunWhileEvicted', () => {
  it('lets only Omenstrat and Connect run while evicted', () => {
    const agents = Object.entries(AGENT_CONFIG)
      .filter(([, config]) => config.canRunWhileEvicted)
      .map(([agentType]) => agentType);

    expect(agents).toEqual([AgentMap.PredictTrader, AgentMap.Connect]);
  });
});

describe('AGENT_CONFIG Connect staking', () => {
  it('lets Connect stake on Gnosis and Robinhood only, never Polygon', () => {
    expect(AGENT_CONFIG[AgentMap.Connect].stakingChains).toEqual([
      EvmChainIdMap.Gnosis,
      EvmChainIdMap.Robinhood,
    ]);
  });

  it('keeps Connect unstaked by default', () => {
    expect(AGENT_CONFIG[AgentMap.Connect].defaultStakingProgramId).toBe(
      'no_staking',
    );
  });

  describe.each(
    Object.entries(AGENT_CONFIG).filter(([, config]) => config.stakingChains),
  )('%s stakingChains', (_, config) => {
    it('lists only chains the agent supports', () => {
      const supported = config.supportedChains ?? [config.evmHomeChainId];
      for (const chainId of config.stakingChains ?? []) {
        expect(supported).toContain(chainId);
      }
    });

    it('is set only on an agent that defaults to no_staking', () => {
      expect(config.defaultStakingProgramId).toBe('no_staking');
    });

    it('is set only on an agent whose staking is not required', () => {
      // isStakingAvailable reads stakingChains; useNotifyOnActivityGoal reads
      // hasStaking, so the two must not disagree
      expect(config.hasStaking).toBe(false);
    });
  });

  it('runs only Connect on minutes per run', () => {
    const agents = Object.entries(AGENT_CONFIG)
      .filter(([, config]) => config.runsOnMinutesPerRun)
      .map(([agentType]) => agentType);

    expect(agents).toEqual([AgentMap.Connect]);
  });
});

describe('AGENT_CONFIG hasAgentChat', () => {
  it('shows the agent chat Overview only for Omenstrat, Polystrat, Optimus, Basius and Connect', () => {
    const agentsWithChat = Object.entries(AGENT_CONFIG)
      .filter(([, config]) => config.hasAgentChat)
      .map(([agentType]) => agentType);

    expect(agentsWithChat.sort()).toEqual(
      [
        AgentMap.PredictTrader,
        AgentMap.Polystrat,
        AgentMap.Optimus,
        AgentMap.Basius,
        AgentMap.Connect,
      ].sort(),
    );
  });
});

describe('ACTIVE_AGENTS', () => {
  it('is derived from AGENT_CONFIG by filtering enabled agents', () => {
    const expected = Object.entries(AGENT_CONFIG).filter(
      ([, config]) => !!config.isAgentEnabled,
    );
    expect(ACTIVE_AGENTS).toEqual(expected);
  });
});

describe('AVAILABLE_FOR_ADDING_AGENTS', () => {
  it('is derived from ACTIVE_AGENTS by excluding under-construction and fully retired agents', () => {
    const expected = ACTIVE_AGENTS.filter(
      ([, config]) => !config.isUnderConstruction && !config.isFullyRetired,
    );
    expect(AVAILABLE_FOR_ADDING_AGENTS).toEqual(expected);
  });

  it('includes agents with isAddingNewBlocked (they occupy a slot but block new creation, not listing)', () => {
    const blocked = AVAILABLE_FOR_ADDING_AGENTS.filter(
      ([, config]) => config.isAddingNewBlocked,
    );
    expect(blocked.length).toBeGreaterThan(0);
  });
});

describe('lifecycle flag invariants', () => {
  // isFullyRetired is purely presentational (hides the agent from selection);
  // it relies on isPhasedOut for run-blocking and on isAgentEnabled for the
  // sidebar entry / withdraw flow. An agent flagged isFullyRetired alone would
  // vanish from selection while still running and auto-running.
  it('every isFullyRetired agent is also isPhasedOut', () => {
    Object.entries(AGENT_CONFIG).forEach(([agentType, config]) => {
      if (!config.isFullyRetired) return;
      expect({ agentType, isPhasedOut: config.isPhasedOut }).toEqual({
        agentType,
        isPhasedOut: true,
      });
    });
  });

  it('every isPhasedOut agent stays isAgentEnabled so withdraw remains reachable', () => {
    Object.entries(AGENT_CONFIG).forEach(([agentType, config]) => {
      if (!config.isPhasedOut) return;
      expect({ agentType, isAgentEnabled: config.isAgentEnabled }).toEqual({
        agentType,
        isAgentEnabled: true,
      });
    });
  });
});

describe('legacy agents', () => {
  it('marks exactly Omenstrat, Polystrat, Optimus and Basius as legacy', () => {
    const legacy = Object.entries(AGENT_CONFIG)
      .filter(([, config]) => config.isLegacy)
      .map(([agentType]) => agentType);
    expect(legacy).toEqual([
      AgentMap.PredictTrader,
      AgentMap.Polystrat,
      AgentMap.Optimus,
      AgentMap.Basius,
    ]);
  });
});

describe('Polystrat creation', () => {
  it('still allows creating new Polystrat agents', () => {
    expect(
      AVAILABLE_FOR_ADDING_AGENTS.map(([agentType]) => agentType),
    ).toContain(AgentMap.Polystrat);
  });
});

describe('Optimus creation', () => {
  it('allows creating new Optimus agents', () => {
    expect(AGENT_CONFIG[AgentMap.Optimus].isAddingNewBlocked).toBe(false);
    expect(AGENT_CONFIG[AgentMap.Optimus].isUnderConstruction).toBeFalsy();
  });
});

describe('PettAi phase-out', () => {
  it('is marked phased out', () => {
    expect(AGENT_CONFIG[AgentMap.PettAi].isPhasedOut).toBe(true);
  });

  it('is marked fully retired', () => {
    expect(AGENT_CONFIG[AgentMap.PettAi].isFullyRetired).toBe(true);
  });

  it('still blocks creation of new instances', () => {
    expect(AGENT_CONFIG[AgentMap.PettAi].isAddingNewBlocked).toBe(true);
  });

  it('has no shutdownDate (superseded by phase-out)', () => {
    expect(AGENT_CONFIG[AgentMap.PettAi].shutdownDate).toBeUndefined();
  });

  it('stays enabled and listed so the sidebar entry and withdraw flow remain reachable', () => {
    expect(AGENT_CONFIG[AgentMap.PettAi].isAgentEnabled).toBe(true);
    const pettAiEntry = ACTIVE_AGENTS.find(
      ([agentType]) => agentType === AgentMap.PettAi,
    );
    expect(pettAiEntry).toBeDefined();
  });

  it('does NOT appear in AVAILABLE_FOR_ADDING_AGENTS (isFullyRetired filters it from slot count)', () => {
    const pettAiEntry = AVAILABLE_FOR_ADDING_AGENTS.find(
      ([agentType]) => agentType === AgentMap.PettAi,
    );
    expect(pettAiEntry).toBeUndefined();
  });
});

describe('Agents.fun phase-out', () => {
  it('is marked phased out', () => {
    expect(AGENT_CONFIG[AgentMap.AgentsFun].isPhasedOut).toBe(true);
  });

  it('stays enabled and listed so the sidebar entry and withdraw flow remain reachable', () => {
    expect(AGENT_CONFIG[AgentMap.AgentsFun].isAgentEnabled).toBe(true);
    const entry = ACTIVE_AGENTS.find(
      ([agentType]) => agentType === AgentMap.AgentsFun,
    );
    expect(entry).toBeDefined();
  });

  it('still blocks creation of new instances', () => {
    expect(AGENT_CONFIG[AgentMap.AgentsFun].isAddingNewBlocked).toBe(true);
  });

  it('is not under construction (keeps staking section visible)', () => {
    expect(AGENT_CONFIG[AgentMap.AgentsFun].isUnderConstruction).toBe(false);
  });
});

describe('defensive guard: getModiusUsdcConfig throws when USDC config is missing', () => {
  it('throws "Modius USDC config not found"', () => {
    expect(() => {
      jest.isolateModules(() => {
        jest.mock('../../config/tokens', () => {
          const actual = jest.requireActual('../../config/tokens');
          return {
            ...actual,
            MODE_TOKEN_CONFIG: {},
          };
        });
        require('../../config/agents');
      });
    }).toThrow('Modius USDC config not found');
  });
});

describe('defensive guard: getOptimusUsdcConfig throws when USDC config is missing', () => {
  afterEach(unstubGuardMocks);

  it('throws "Optimus USDC config not found"', () => {
    expect(() => {
      jest.isolateModules(() => {
        jest.mock('../../config/tokens', () => {
          const actual = jest.requireActual('../../config/tokens');
          return {
            ...actual,
            OPTIMISM_TOKEN_CONFIG: {},
          };
        });
        stubConnectTemplate();
        require('../../config/agents');
      });
    }).toThrow('Optimus USDC config not found');
  });
});

describe('defensive guard: getPolystratPusdConfig throws when pUSD config is missing', () => {
  afterEach(unstubGuardMocks);

  it('throws "Polystrat pUSD config not found"', () => {
    expect(() => {
      jest.isolateModules(() => {
        jest.mock('../../config/tokens', () => {
          const actual = jest.requireActual('../../config/tokens');
          return {
            ...actual,
            POLYGON_TOKEN_CONFIG: {},
          };
        });
        stubConnectTemplate();
        require('../../config/agents');
      });
    }).toThrow('Polystrat pUSD config not found');
  });
});

// The Select Staking page recommends `defaultStakingProgramId` as-is, and
// switches to the full list when the default is not in the selectable set.
// Guard the config so a deprecated / unsupported default can't silently
// remove the "Recommended configuration" card (see SelectStakingPage).
// An agent nobody can add has no live program left to default to, so its
// default must be retired instead.
describe('AGENT_CONFIG defaultStakingProgramId', () => {
  const stakedByDefault = Object.entries(AGENT_CONFIG).filter(
    ([, config]) =>
      config.isAgentEnabled &&
      config.defaultStakingProgramId !== NO_STAKING_PROGRAM_ID,
  );
  const [addable, notAddable] = partition(
    stakedByDefault,
    ([, config]) => !config.isAddingNewBlocked && !config.isUnderConstruction,
  );

  it.each(addable)(
    '%s default is a non-deprecated, non-retired program on its home chain that supports the agent',
    (agentType, config) => {
      const program =
        STAKING_PROGRAMS[config.evmHomeChainId][config.defaultStakingProgramId];
      expect(program).toBeDefined();
      expect(program.deprecated).toBeFalsy();
      expect(program.retired).toBeFalsy();
      expect(program.agentsSupported).toContain(agentType);
    },
  );

  it.each(notAddable)(
    '%s cannot be added, and its default is a retired program on its home chain that supports the agent',
    (agentType, config) => {
      const program =
        STAKING_PROGRAMS[config.evmHomeChainId][config.defaultStakingProgramId];
      expect(program).toBeDefined();
      expect(program.retired).toBe(true);
      expect(program.agentsSupported).toContain(agentType);
    },
  );

  it.each([
    [AgentMap.PredictTrader, STAKING_PROGRAM_IDS.OmenstratVIII],
    [AgentMap.Polystrat, STAKING_PROGRAM_IDS.PolystratVII],
    [AgentMap.Optimus, STAKING_PROGRAM_IDS.OptimusIV],
    [AgentMap.Basius, STAKING_PROGRAM_IDS.BasiusIV],
  ])(
    '%s defaults to its 50 OLAS-deposit program %s',
    (agentType, programId) => {
      const config = AGENT_CONFIG[agentType];
      expect(config.defaultStakingProgramId).toBe(programId);
      expect(
        STAKING_PROGRAMS[config.evmHomeChainId][programId].stakingRequirements
          .OLAS,
      ).toBe(100); // 50 OLAS deposit plus a 50 OLAS bond
    },
  );
});
