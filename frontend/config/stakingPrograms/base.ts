import { Contract as MulticallContract } from 'ethers-multicall';

import { STAKING_TOKEN_PROXY_ABI } from '@/abis/stakingTokenProxy';
import { AgentMap, EvmChainIdMap, STAKING_PROGRAM_IDS } from '@/constants';
import { Address } from '@/types';
import { deriveStakingProgramId } from '@/utils';

import { BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS } from '../activityCheckers';
import { MECHS, MechType } from '../mechs';
import { TokenSymbolMap } from '../tokens';
import type { StakingProgramMap } from '.';

const BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES: Record<string, Address> = {
  [STAKING_PROGRAM_IDS.MemeBaseAlpha2]:
    '0xc653622FD75026a020995a1d8c8651316cBBc4dA',
  [STAKING_PROGRAM_IDS.MemeBaseBeta]:
    '0x6011E09e7c095e76980b22498d69dF18EB62BeD8',
  [STAKING_PROGRAM_IDS.MemeBaseBeta2]:
    '0xfb7669c3AdF673b3A545Fa5acd987dbfdA805e22',
  [STAKING_PROGRAM_IDS.MemeBaseBeta3]:
    '0xCA61633b03c54F64b6A7F1f9A9C0A6Feb231Cc4D',
  [STAKING_PROGRAM_IDS.AgentsFun1]:
    '0x2585e63df7BD9De8e058884D496658a030b5c6ce',
  [STAKING_PROGRAM_IDS.AgentsFun2]:
    '0x26FA75ef9Ccaa60E58260226A71e9d07564C01bF',
  [STAKING_PROGRAM_IDS.AgentsFun3]:
    '0x4D4233EBF0473Ca8f34d105A6256A2389176F0Ce',
  [STAKING_PROGRAM_IDS.PettAiAgent]:
    '0x31183503be52391844594b4B587F0e764eB3956E',
  [STAKING_PROGRAM_IDS.PettAiAgent2]:
    '0xEA15F76D7316B09b3f89613e32d3B780619d61e2',
  [STAKING_PROGRAM_IDS.PettAiAgent3]:
    '0xFA0ca3935758cB81D35A8F1395b9Eb5a596ce301',
  [STAKING_PROGRAM_IDS.PettAiAgent4]:
    '0x00D544c10BDC0E9b0a71CeAF52C1342BB8f21c1D',
  [STAKING_PROGRAM_IDS.BasiusI]: '0x0fB55CEf7B12B76ea52900325461a5443F51B43F',
  [STAKING_PROGRAM_IDS.BasiusII]: '0x728ca3b024Ba4c273695Df6e45e79DB675B8c756',
  [STAKING_PROGRAM_IDS.BasiusIII]: '0x9593C4524DF86f46935aa0eC996B4ccBe71c8234',
  [STAKING_PROGRAM_IDS.BasiusIV]: '0x180E4A9A59BA5B6817fA0668A864343147E8A63b',
  [STAKING_PROGRAM_IDS.BasiusV]: '0xad7f7DE6909f1DE49c14F4003d37485A02012159',
  [STAKING_PROGRAM_IDS.BasiusVI]: '0x3639E1C2F9a7FF11aAdD239Cd778A7b5af39820b',
};

export const BASE_STAKING_PROGRAMS: StakingProgramMap = {
  [STAKING_PROGRAM_IDS.MemeBaseAlpha2]: {
    retired: true,
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'MemeBase Alpha II',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 100,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[
        STAKING_PROGRAM_IDS.MemeBaseAlpha2
      ],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseAlpha2
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseAlpha2
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseAlpha2
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.MemeBaseBeta]: {
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'MemeBase Beta I',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 100,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.MemeBaseBeta],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.MemeBaseBeta2]: {
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'MemeBase Beta II',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 1000,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[
        STAKING_PROGRAM_IDS.MemeBaseBeta2
      ],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta2
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta2
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta2
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.MemeBaseBeta3]: {
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'MemeBase Beta III',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 5000,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[
        STAKING_PROGRAM_IDS.MemeBaseBeta3
      ],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta3
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta3
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.MemeBaseBeta3
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.AgentsFun1]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Agents.fun 1',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 100,
    },
    mechType: MechType.Marketplace,
    mech: MECHS[EvmChainIdMap.Base][MechType.Marketplace].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.AgentsFun1],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun1],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun1],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun1],
    ),
  },
  [STAKING_PROGRAM_IDS.AgentsFun2]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Agents.fun 2',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 1000,
    },
    mechType: MechType.Marketplace,
    mech: MECHS[EvmChainIdMap.Base][MechType.Marketplace].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.AgentsFun2],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun2],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun2],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun2],
    ),
  },
  [STAKING_PROGRAM_IDS.AgentsFun3]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Agents.fun 3',
    agentsSupported: [AgentMap.AgentsFun],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 5000,
    },
    mechType: MechType.Marketplace,
    mech: MECHS[EvmChainIdMap.Base][MechType.Marketplace].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.AgentsFun3],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun3],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun3],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.AgentsFun3],
    ),
  },
  [STAKING_PROGRAM_IDS.PettAiAgent]: {
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'Pett.AI Agent Staking Contract',
    agentsSupported: [AgentMap.PettAi],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 20,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.PettAiAgent],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.PettAiAgent],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.PettAiAgent],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.PettAiAgent],
    ),
  },
  [STAKING_PROGRAM_IDS.PettAiAgent2]: {
    retired: true,
    deprecated: true,
    chainId: EvmChainIdMap.Base,
    name: 'Pett.AI Agent Staking Contract 2',
    agentsSupported: [AgentMap.PettAi],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 40,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.PettAiAgent2],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent2
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent2
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent2
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.PettAiAgent3]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Pett.AI Agent Staking Contract',
    agentsSupported: [AgentMap.PettAi],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 20,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.PettAiAgent3],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent3
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent3
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent3
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.PettAiAgent4]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Pett.AI Agent Staking Contract 2',
    agentsSupported: [AgentMap.PettAi],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 40,
    },
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.PettAiAgent4],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent4
      ],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent4
      ],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[
        STAKING_PROGRAM_IDS.PettAiAgent4
      ],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusI]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Basius I',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 100,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusI],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusI],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusI],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusI],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusII]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Basius II',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 1000,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusII],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusII],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusII],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusII],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusIII]: {
    retired: true,
    chainId: EvmChainIdMap.Base,
    name: 'Basius III',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 5000,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusIII],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIII],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIII],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIII],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusIV]: {
    chainId: EvmChainIdMap.Base,
    name: 'Basius IV',
    stakingVersion: '0.4',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 100,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusIV],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIV],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIV],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusIV],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusV]: {
    chainId: EvmChainIdMap.Base,
    name: 'Basius V',
    stakingVersion: '0.4',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 1000,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusV],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusV],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusV],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusV],
    ),
  },
  [STAKING_PROGRAM_IDS.BasiusVI]: {
    chainId: EvmChainIdMap.Base,
    name: 'Basius VI',
    stakingVersion: '0.4',
    activityTarget: 1,
    agentsSupported: [AgentMap.Basius],
    stakingRequirements: {
      [TokenSymbolMap.OLAS]: 5000,
    },
    mechType: MechType.MarketplaceV2,
    mech: MECHS[EvmChainIdMap.Base][MechType.MarketplaceV2].contract,
    activityChecker:
      BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS[STAKING_PROGRAM_IDS.BasiusVI],
    address:
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusVI],
    contract: new MulticallContract(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusVI],
      STAKING_TOKEN_PROXY_ABI,
    ),
    id: deriveStakingProgramId(
      BASE_STAKING_PROGRAMS_CONTRACT_ADDRESSES[STAKING_PROGRAM_IDS.BasiusVI],
    ),
  },
};
