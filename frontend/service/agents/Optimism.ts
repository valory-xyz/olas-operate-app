import { ethers } from 'ethers';
import { formatEther } from 'ethers/lib/utils';

import { MechType } from '@/config/mechs';
import { STAKING_PROGRAMS } from '@/config/stakingPrograms';
import { OPTIMISM_STAKING_PROGRAMS } from '@/config/stakingPrograms/optimism';
import {
  AgentEvmChainId,
  EvmChainIdMap,
  OptimismStakingProgramId,
  PROVIDERS,
  StakingProgramId,
} from '@/constants';
import {
  Address,
  ServiceStakingDetails,
  StakingContractDetails,
  StakingRewardsInfo,
} from '@/types';
import { isValidServiceId } from '@/utils';
import { getNowInSeconds } from '@/utils/time';

import {
  ONE_YEAR,
  StakedAgentService,
} from './shared-services/StakedAgentService';

const REQUESTS_SAFETY_MARGIN = 1;

export abstract class OptimismService extends StakedAgentService {
  static getAgentStakingRewardsInfo = async ({
    agentMultisigAddress,
    serviceId,
    stakingProgramId,
    chainId = EvmChainIdMap.Optimism,
  }: {
    agentMultisigAddress: Address;
    serviceId: number;
    stakingProgramId: StakingProgramId; // TODO: should infer type OptimismStakingProgramId
    chainId?: AgentEvmChainId;
  }): Promise<StakingRewardsInfo | undefined> => {
    if (!agentMultisigAddress) return;
    if (!isValidServiceId(serviceId)) return;

    const stakingProgramConfig = STAKING_PROGRAMS[chainId][stakingProgramId];
    if (!stakingProgramConfig) throw new Error('Staking program not found');

    const {
      activityChecker,
      contract: stakingTokenProxyContract,
      mech: mechContract,
      mechType,
    } = stakingProgramConfig;

    // New (decoupled-activity) Optimus contracts use the mech-marketplace
    // activity checker: epoch activity is the count of marketplace requests,
    // read from the mech contract. Legacy contracts count safe multisig nonces
    // via the activity checker.
    const isMarketplaceRegime =
      mechType === MechType.MarketplaceV2 && !!mechContract;

    const provider = PROVIDERS[chainId].multicallProvider;
    const contractCalls = [
      stakingTokenProxyContract.getServiceInfo(serviceId),
      stakingTokenProxyContract.livenessPeriod(),
      stakingTokenProxyContract.rewardsPerSecond(),
      stakingTokenProxyContract.calculateStakingReward(serviceId),
      stakingTokenProxyContract.minStakingDeposit(),
      stakingTokenProxyContract.tsCheckpoint(),
      activityChecker.livenessRatio(),
      isMarketplaceRegime
        ? mechContract!.mapRequestCounts(agentMultisigAddress)
        : activityChecker.getMultisigNonces(agentMultisigAddress),
    ];
    const { reads: multicallResponse, isAwaitingBaseline } =
      await StakedAgentService.readWithBaseline(
        provider,
        stakingProgramConfig,
        serviceId,
        contractCalls,
      );

    const [
      serviceInfo,
      livenessPeriod,
      rewardsPerSecond,
      accruedStakingReward,
      minStakingDeposit,
      tsCheckpoint,
      livenessRatio,
      activityRead,
    ] = multicallResponse;

    const lastNonces = serviceInfo[2];
    const isServiceStaked = lastNonces.length > 0;

    // Calculate the number of requests required to be eligible for rewards
    const secondsSinceCheckpoint = getNowInSeconds() - tsCheckpoint;
    const effectivePeriod = Math.max(livenessPeriod, secondsSinceCheckpoint);
    const requiredRequests =
      (Math.ceil(effectivePeriod) * livenessRatio) / 1e18 +
      REQUESTS_SAFETY_MARGIN;

    // Requests handled since last checkpoint. Marketplace regime compares the
    // mech request counter against its checkpoint snapshot (serviceInfo[2][1]);
    // legacy regime compares safe multisig nonces (serviceInfo[2][0]).
    const eligibleRequests = isServiceStaked
      ? isMarketplaceRegime
        ? activityRead - lastNonces[1]
        : activityRead[0] - lastNonces[0]
      : 0;

    // Check eligibility for rewards
    const isEligibleForRewards =
      !isAwaitingBaseline && eligibleRequests >= requiredRequests;

    // Available rewards for the current epoch
    const expectedEpochRewards = rewardsPerSecond * livenessPeriod;
    const lateCheckpointRewards = rewardsPerSecond * secondsSinceCheckpoint;
    const availableRewardsForEpoch = Math.max(
      expectedEpochRewards,
      lateCheckpointRewards,
    );

    // Minimum amount that must be staked (double the minimum deposit)
    const minimumStakedAmount =
      parseFloat(formatEther(`${minStakingDeposit}`)) * 2;

    return {
      serviceInfo,
      livenessPeriod,
      livenessRatio,
      rewardsPerSecond,
      isEligibleForRewards,
      isAwaitingBaseline,
      activityThisEpoch: eligibleRequests,
      availableRewardsForEpoch,
      accruedServiceStakingRewards: parseFloat(
        formatEther(`${accruedStakingReward}`),
      ),
      minimumStakedAmount,
      tsCheckpoint,
    } satisfies StakingRewardsInfo;
  };

  static getAvailableRewardsForEpoch = async (
    stakingProgramId: StakingProgramId,
    chainId: AgentEvmChainId = EvmChainIdMap.Optimism,
  ): Promise<bigint | undefined> => {
    const stakingTokenProxy =
      STAKING_PROGRAMS[chainId][stakingProgramId]?.contract;
    if (!stakingTokenProxy) return;

    const { multicallProvider } = PROVIDERS[chainId];
    const contractCalls = [
      stakingTokenProxy.rewardsPerSecond(),
      stakingTokenProxy.livenessPeriod(), // epoch length
      stakingTokenProxy.tsCheckpoint(), // last checkpoint timestamp
    ];
    const multicallResponse = await multicallProvider.all(contractCalls);

    const [rewardsPerSecond, livenessPeriod, tsCheckpoint] = multicallResponse;
    const expectedRewards = rewardsPerSecond * livenessPeriod;
    const lateCheckpointRewards =
      rewardsPerSecond * (getNowInSeconds() - tsCheckpoint);

    return BigInt(Math.max(expectedRewards, lateCheckpointRewards));
  };

  /**
   * Get service details by it's NftTokenId on a provided staking contract
   */
  static getServiceStakingDetails = async (
    serviceNftTokenId: number,
    stakingProgramId: StakingProgramId,
    chainId: AgentEvmChainId = EvmChainIdMap.Optimism,
  ): Promise<ServiceStakingDetails> => {
    const { multicallProvider } = PROVIDERS[chainId];

    const { contract: stakingTokenProxy } =
      STAKING_PROGRAMS[chainId][stakingProgramId];

    const contractCalls = [
      stakingTokenProxy.getServiceInfo(serviceNftTokenId),
      stakingTokenProxy.getStakingState(serviceNftTokenId),
    ];
    const multicallResponse = await multicallProvider.all(contractCalls);
    const [serviceInfo, serviceStakingState] = multicallResponse;

    return {
      serviceStakingStartTime: serviceInfo.tsStart.toNumber(),
      serviceStakingState,
    };
  };

  /**
   * Get staking contract info by staking program name
   * eg. Alpha, Beta, Beta2
   */
  static getStakingContractDetails = async (
    stakingProgramId: StakingProgramId,
    chainId: AgentEvmChainId,
  ): Promise<StakingContractDetails | undefined> => {
    const { multicallProvider } = PROVIDERS[chainId];

    const stakingTokenProxy =
      OPTIMISM_STAKING_PROGRAMS[stakingProgramId as OptimismStakingProgramId]
        ?.contract;
    if (!stakingTokenProxy) return;

    const contractCalls = [
      stakingTokenProxy.availableRewards(),
      stakingTokenProxy.maxNumServices(),
      stakingTokenProxy.getServiceIds(),
      stakingTokenProxy.minStakingDuration(),
      stakingTokenProxy.minStakingDeposit(),
      stakingTokenProxy.rewardsPerSecond(),
      stakingTokenProxy.numAgentInstances(),
      stakingTokenProxy.livenessPeriod(),
      stakingTokenProxy.epochCounter(),
    ];
    const multicallResponse = await multicallProvider.all(contractCalls);

    const [
      availableRewardsInBN,
      maxNumServicesInBN,
      getServiceIdsInBN,
      minStakingDurationInBN,
      minStakingDeposit,
      rewardsPerSecond,
      numAgentInstances,
      livenessPeriod,
      epochCounter,
    ] = multicallResponse;

    const availableRewards = parseFloat(
      ethers.utils.formatUnits(availableRewardsInBN, 18),
    );
    const serviceIds: number[] = getServiceIdsInBN.map((id: bigint) =>
      Number(id),
    );
    const maxNumServices: number = maxNumServicesInBN.toNumber();

    // Calculate annual rewards (used for APY)
    const rewardsPerYear = rewardsPerSecond.mul(ONE_YEAR);

    // APY
    let apy = 0;
    if (rewardsPerSecond.gt(0) && minStakingDeposit.gt(0)) {
      const annualPercentage = rewardsPerYear.mul(100).div(minStakingDeposit);
      apy = Number(annualPercentage) / (1 + numAgentInstances.toNumber());
    }

    // Required OLAS stake (min deposit per agent instance)
    const stakeRequiredInWei = minStakingDeposit.add(
      minStakingDeposit.mul(numAgentInstances),
    );
    const olasStakeRequired = Number(formatEther(stakeRequiredInWei));

    // Rewards earned per work period
    const rewardsPerWorkPeriod =
      Number(formatEther(rewardsPerSecond as bigint)) *
      livenessPeriod.toNumber();

    return {
      availableRewards,
      maxNumServices,
      serviceIds,
      minimumStakingDuration: minStakingDurationInBN.toNumber(),
      minStakingDeposit: parseFloat(formatEther(minStakingDeposit)),
      apy,
      olasStakeRequired,
      rewardsPerWorkPeriod,
      epochCounter: epochCounter.toNumber(),
      livenessPeriod: livenessPeriod.toNumber(),
    };
  };
}
