/**
 * Check if the staking contract has been removed from Voting (i.e., it will no longer receive OLAS used for rewards):
 * [Etherscan Contract Link](https://etherscan.io/address/0xe8748e2CE2a4621425499bd26Aa8EF95Cf0C0730#readContract#F10)
 * Removals before 2026-12-16 are only on the [previous contract](https://etherscan.io/address/0x95418b46d5566D3d1ea62C12Aea91227E566c5c1#readContract#F10)
 * If it has been removed, it shouldn’t be considered a staking contract anymore and also won’t appear in the Voting list:
 * [Govern App](https://govern.olas.network/contracts)
 */

import { Contract as MulticallContract } from 'ethers-multicall';

import { MECH_ACTIVITY_CHECKER_ABI } from '@/abis/mechActivityChecker';
import { MEME_ACTIVITY_CHECKER_ABI } from '@/abis/memeActivityChecker';
import { PET_ACTIVITY_CHECKER_ABI } from '@/abis/petActivityChecker';
import { REQUESTER_ACTIVITY_CHECKER_ABI } from '@/abis/requesterActivityChecker';
import { STAKING_ACTIVITY_CHECKER_ABI } from '@/abis/stakingActivityChecker';
import {
  OptimismStakingProgramId,
  RobinhoodStakingProgramId,
  STAKING_PROGRAM_IDS,
} from '@/constants';
import { Address } from '@/types';

const getMechActivityCheckerContract = (
  address: Address,
): MulticallContract => {
  return new MulticallContract(address, MECH_ACTIVITY_CHECKER_ABI);
};

const getRequesterActivityCheckerContract = (
  address: Address,
): MulticallContract => {
  return new MulticallContract(address, REQUESTER_ACTIVITY_CHECKER_ABI);
};

const getStakingActivityCheckerContract = (
  address: Address,
): MulticallContract => {
  return new MulticallContract(address, STAKING_ACTIVITY_CHECKER_ABI);
};

const getMemeActivityCheckerContract = (
  address: Address,
): MulticallContract => {
  return new MulticallContract(address, MEME_ACTIVITY_CHECKER_ABI);
};

const getPetActivityCheckerContract = (address: Address): MulticallContract => {
  return new MulticallContract(address, PET_ACTIVITY_CHECKER_ABI);
};

export const GNOSIS_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  string,
  MulticallContract
> = {
  [STAKING_PROGRAM_IDS.PearlAlpha]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta2]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta3]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta4]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta5]: getMechActivityCheckerContract(
    '0x155547857680A6D51bebC5603397488988DEb1c8',
  ),
  [STAKING_PROGRAM_IDS.PearlBeta6]: getRequesterActivityCheckerContract(
    '0xfE1D36820546cE5F3A58405950dC2F5ccDf7975C',
  ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace]:
    getRequesterActivityCheckerContract(
      '0x7Ec96996Cd146B91779f01419db42E67463817a0',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace1]:
    getRequesterActivityCheckerContract(
      '0x95b37c45BADAf4668c18d00501948196761736b1',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace2]:
    getRequesterActivityCheckerContract(
      '0x95b37c45BADAf4668c18d00501948196761736b1',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace3]:
    getRequesterActivityCheckerContract(
      '0xd1185503F457c6234FAAf34436f9AB18948AA71B',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace4]:
    getRequesterActivityCheckerContract(
      '0xd1185503F457c6234FAAf34436f9AB18948AA71B',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace5]:
    getRequesterActivityCheckerContract(
      '0x72C7A5E1b684966C3326c86A7D27c7C570Cc4DAC',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace6]:
    getRequesterActivityCheckerContract(
      '0x72C7A5E1b684966C3326c86A7D27c7C570Cc4DAC',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace7]:
    getRequesterActivityCheckerContract(
      '0x72C7A5E1b684966C3326c86A7D27c7C570Cc4DAC',
    ),
  [STAKING_PROGRAM_IDS.PearlBetaMechMarketplace8]:
    getRequesterActivityCheckerContract(
      '0x95b37c45BADAf4668c18d00501948196761736b1',
    ),
  // Omenstrat (decoupled-activity) — shared V2 requester activity checker.
  [STAKING_PROGRAM_IDS.OmenstratI]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratII]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratIII]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratIV]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratV]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratVI]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratVII]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratVIII]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratIX]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.OmenstratX]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  // Connect — the same V2 requester activity checker as Omenstrat.
  [STAKING_PROGRAM_IDS.ConnectGnosisI]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
  [STAKING_PROGRAM_IDS.ConnectGnosisII]: getRequesterActivityCheckerContract(
    '0x3514EeA47C03dF8d9FdD68A469908755d2870c48',
  ),
} as const;

export const BASE_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  string,
  MulticallContract
> = {
  [STAKING_PROGRAM_IDS.MemeBaseAlpha2]: getMemeActivityCheckerContract(
    '0x026AB1c5ea14E61f67d245685D9561c0c2Cb39Ba',
  ),
  [STAKING_PROGRAM_IDS.MemeBaseBeta]: getMemeActivityCheckerContract(
    '0x008F52AF7009e262967caa7Cb79468F92AFEADF9',
  ),
  [STAKING_PROGRAM_IDS.MemeBaseBeta2]: getMemeActivityCheckerContract(
    '0x026AB1c5ea14E61f67d245685D9561c0c2Cb39Ba',
  ),
  [STAKING_PROGRAM_IDS.MemeBaseBeta3]: getMemeActivityCheckerContract(
    '0x026AB1c5ea14E61f67d245685D9561c0c2Cb39Ba',
  ),
  [STAKING_PROGRAM_IDS.AgentsFun1]: getRequesterActivityCheckerContract(
    '0x87C9922A099467E5A80367553e7003349FE50106',
  ),
  [STAKING_PROGRAM_IDS.AgentsFun2]: getRequesterActivityCheckerContract(
    '0x4bEb05F76f4563DE7BCB6276915C3E1F71184D8f',
  ),
  [STAKING_PROGRAM_IDS.AgentsFun3]: getRequesterActivityCheckerContract(
    '0xF0814A105c1b684922Fce8C3b80d7B6Ff1e399F9',
  ),
  [STAKING_PROGRAM_IDS.PettAiAgent]: getPetActivityCheckerContract(
    '0x7aD8E6032849Edd8bF742E459722Ee8B10e2cCFc',
  ),
  [STAKING_PROGRAM_IDS.PettAiAgent2]: getPetActivityCheckerContract(
    '0x7aD8E6032849Edd8bF742E459722Ee8B10e2cCFc',
  ),
  [STAKING_PROGRAM_IDS.PettAiAgent3]: getPetActivityCheckerContract(
    '0x7aD8E6032849Edd8bF742E459722Ee8B10e2cCFc',
  ),
  [STAKING_PROGRAM_IDS.PettAiAgent4]: getPetActivityCheckerContract(
    '0x7aD8E6032849Edd8bF742E459722Ee8B10e2cCFc',
  ),
  // Basius (decoupled-activity) — shared V2 requester activity checker.
  [STAKING_PROGRAM_IDS.BasiusI]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
  [STAKING_PROGRAM_IDS.BasiusII]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
  [STAKING_PROGRAM_IDS.BasiusIII]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
  [STAKING_PROGRAM_IDS.BasiusIV]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
  [STAKING_PROGRAM_IDS.BasiusV]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
  [STAKING_PROGRAM_IDS.BasiusVI]: getRequesterActivityCheckerContract(
    '0xE73C4e90983aa65d42b2de968E0C8F25Ced835A8',
  ),
} as const;

export const MODE_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  string,
  MulticallContract
> = {
  [STAKING_PROGRAM_IDS.ModiusAlpha]: getStakingActivityCheckerContract(
    '0x07bc3C23DbebEfBF866Ca7dD9fAA3b7356116164',
  ),
  [STAKING_PROGRAM_IDS.OptimusAlpha]: getStakingActivityCheckerContract(
    '0x07bc3C23DbebEfBF866Ca7dD9fAA3b7356116164',
  ),
  [STAKING_PROGRAM_IDS.ModiusAlpha2]: getStakingActivityCheckerContract(
    '0x07bc3C23DbebEfBF866Ca7dD9fAA3b7356116164',
  ),
  [STAKING_PROGRAM_IDS.ModiusAlpha3]: getStakingActivityCheckerContract(
    '0x07bc3C23DbebEfBF866Ca7dD9fAA3b7356116164',
  ),
  [STAKING_PROGRAM_IDS.ModiusAlpha4]: getStakingActivityCheckerContract(
    '0x07bc3C23DbebEfBF866Ca7dD9fAA3b7356116164',
  ),
} as const;

export const OPTIMISM_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  OptimismStakingProgramId,
  MulticallContract
> = {
  [STAKING_PROGRAM_IDS.OptimusAlpha2]: getStakingActivityCheckerContract(
    '0x7Fd1F4b764fA41d19fe3f63C85d12bf64d2bbf68',
  ),
  [STAKING_PROGRAM_IDS.OptimusAlpha3]: getStakingActivityCheckerContract(
    '0x7Fd1F4b764fA41d19fe3f63C85d12bf64d2bbf68',
  ),
  [STAKING_PROGRAM_IDS.OptimusAlpha4]: getStakingActivityCheckerContract(
    '0x7Fd1F4b764fA41d19fe3f63C85d12bf64d2bbf68',
  ),
  // Optimus (decoupled-activity) — shared V2 requester activity checker.
  [STAKING_PROGRAM_IDS.OptimusI]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
  [STAKING_PROGRAM_IDS.OptimusII]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
  [STAKING_PROGRAM_IDS.OptimusIII]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
  [STAKING_PROGRAM_IDS.OptimusIV]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
  [STAKING_PROGRAM_IDS.OptimusV]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
  [STAKING_PROGRAM_IDS.OptimusVI]: getRequesterActivityCheckerContract(
    '0x408dCA2b565f5eC7779C181870feFb51Ed67C3F4',
  ),
} as const;

export const POLYGON_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  string,
  MulticallContract
> = {
  [STAKING_PROGRAM_IDS.PolygonBeta1]: getRequesterActivityCheckerContract(
    '0x1f84F8F70dE0651C2d51Bf8850FE9D0289Ba3B3A',
  ),
  [STAKING_PROGRAM_IDS.PolygonBeta2]: getRequesterActivityCheckerContract(
    '0x7F69B6783855772d10A4bc2AFAaE650599F040DB',
  ),
  [STAKING_PROGRAM_IDS.PolygonBeta3]: getRequesterActivityCheckerContract(
    '0x0e998DaAedaCD59ba2F65558a29417b69f05D972',
  ),
  // Polystrat (decoupled-activity) — shared V2 requester activity checker.
  [STAKING_PROGRAM_IDS.PolystratI]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratII]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratIII]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratIV]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratV]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratVI]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratVII]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratVIII]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
  [STAKING_PROGRAM_IDS.PolystratIX]: getRequesterActivityCheckerContract(
    '0x5B70A66fe68c4c86FFd724B58cc56049c70e9D3D',
  ),
} as const;

export const ROBINHOOD_STAKING_PROGRAMS_ACTIVITY_CHECKERS: Record<
  RobinhoodStakingProgramId,
  MulticallContract
> = {
  // Connect — V2 requester activity checker shared by every Connect contract.
  [STAKING_PROGRAM_IDS.ConnectRobinhoodI]: getRequesterActivityCheckerContract(
    '0x8d790f3ac75fD9c0F7fdB84fd09FE8CF7D0dBB6B',
  ),
  [STAKING_PROGRAM_IDS.ConnectRobinhoodII]: getRequesterActivityCheckerContract(
    '0x8d790f3ac75fD9c0F7fdB84fd09FE8CF7D0dBB6B',
  ),
  [STAKING_PROGRAM_IDS.ConnectRobinhoodIII]:
    getRequesterActivityCheckerContract(
      '0x8d790f3ac75fD9c0F7fdB84fd09FE8CF7D0dBB6B',
    ),
} as const;
