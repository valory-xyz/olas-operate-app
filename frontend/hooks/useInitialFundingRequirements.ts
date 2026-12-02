import { constants } from 'ethers';
import { isNil } from 'lodash';
import { useMemo } from 'react';

import { AGENT_CONFIG } from '@/config/agents';
import { CHAIN_CONFIG } from '@/config/chains';
import { stakingProgramsOn } from '@/config/stakingPrograms/byChain';
import {
  getNativeTokenSymbol,
  NATIVE_TOKEN_CONFIG,
  TokenSymbolMap,
} from '@/config/tokens';
import { AgentType } from '@/constants/agent';
import { EvmChainId } from '@/constants/chains';
import { SERVICE_TEMPLATES } from '@/constants/serviceTemplates';
import { ConfigurationTemplate } from '@/types';
import { Address } from '@/types/Address';
import { formatUnitsToNumber } from '@/utils';
import { asEvmChainId } from '@/utils/middlewareHelpers';

import { useMasterWalletContext } from './useWallet';

type ChainTokenSymbol = {
  [chainId in EvmChainId]: {
    [tokenSymbol: string]: number;
  };
};

/**
 * Native wei the middleware adds for the service registration bonds: one
 * agent bond plus one security deposit, 1 wei each (`MIN_AGENT_BOND` and
 * `MIN_SECURITY_DEPOSIT`). Negligible on its own, but the funding screen
 * rounds the middleware total up to 4 decimals, so leaving it out here can
 * make the onboarding estimate land one step lower than the funding screen.
 */
const PROTOCOL_BOND_WEI = 2n;

/**
 * Gets the native token initial gas requirement from fund_requirements config.
 *
 * The agent-EOA amount is doubled to mirror the middleware, which doubles the
 * agent-EOA native requirement on first deployment to cover the one-off ERC8004
 * registration gas for every agent. This keeps the card in sync with the transfer amount.
 *
 * @note The middleware doubling is planned to become additive (agent + fixed
 * amount) rather than multiplicative; update this to match when it's done.
 */
const getNativeInitialGasRequirement = (
  config: ConfigurationTemplate,
): bigint => {
  const fundRequirements = config?.fund_requirements;

  if (!fundRequirements) return 0n;
  const nativeRequirements = fundRequirements[constants.AddressZero as Address];

  if (!nativeRequirements) return 0n;
  const combinedRequirement =
    BigInt(nativeRequirements.safe || 0) +
    BigInt(nativeRequirements.agent || 0) * 2n;

  return combinedRequirement;
};

/**
 * Hook to get the initial funding requirements for a given agent type.
 * Computes static, configuration-based funding requirements from serviceTemplate config
 *
 * @example
 * { 100 : { XDAI: 11.5, OLAS: 40 }}
 */
export const useInitialFundingRequirements = (
  agentType: AgentType,
  /**
   * Optional chain filter. Multi-chain agents (e.g. Connect) have one
   * `configurations` block per chain; pass a chain to compute requirements for
   * just that chain (used by `ConnectChainSelect`). Omit to compute for every
   * configured chain (existing single-chain callers are unaffected).
   */
  chainId?: EvmChainId,
) => {
  const agentConfig = AGENT_CONFIG[agentType];
  const serviceTemplate = SERVICE_TEMPLATES.find(
    (template) => template.agentType === agentType,
  );
  const { additionalRequirements } = AGENT_CONFIG[agentType];
  const stakingProgramId = agentConfig.defaultStakingProgramId;

  const { getMasterSafeOf, isFetched: isMasterWalletsFetched } =
    useMasterWalletContext();

  return useMemo<ChainTokenSymbol>(() => {
    const results = {} as ChainTokenSymbol;

    if (isNil(serviceTemplate) || isNil(getMasterSafeOf)) return results;
    if (!isMasterWalletsFetched) return results;

    Object.entries(serviceTemplate.configurations).forEach(
      ([middlewareChain, config]) => {
        const evmChainId = asEvmChainId(middlewareChain);
        // When a chain filter is provided, skip other chains' configurations.
        if (chainId && evmChainId !== chainId) return;
        const masterSafe = getMasterSafeOf(evmChainId);
        const { safeCreationThreshold: defaultSafeCreationThreshold } =
          CHAIN_CONFIG[evmChainId];
        // If Master safe exists, no need to count it in total requirements
        const safeCreationThreshold = isNil(masterSafe)
          ? defaultSafeCreationThreshold
          : 0n;

        if (!stakingProgramId) return;

        // Total native token requirement =
        // initial gas estimate (incl. doubled agent-EOA first-deployment gas) +
        // safe creation threshold + protocol bonds
        const nativeTokenSymbol = getNativeTokenSymbol(evmChainId);
        const nativeTokenConfig =
          NATIVE_TOKEN_CONFIG[evmChainId]?.[nativeTokenSymbol];
        const monthlyGasEstimate = getNativeInitialGasRequirement(config);
        const totalNativeAmount = formatUnitsToNumber(
          monthlyGasEstimate + safeCreationThreshold + PROTOCOL_BOND_WEI,
          nativeTokenConfig.decimals,
        );

        // OLAS staking requirements
        const minimumStakedAmountRequired =
          stakingProgramsOn(evmChainId)[stakingProgramId]
            ?.stakingRequirements?.[TokenSymbolMap.OLAS] || 0;

        // Additional tokens requirements
        const additionalTokens = additionalRequirements?.[evmChainId] ?? {};

        results[evmChainId] = {
          [TokenSymbolMap.OLAS]: minimumStakedAmountRequired,
          [nativeTokenSymbol]: totalNativeAmount,
          ...additionalTokens,
        };
      },
    );

    return results;
  }, [
    serviceTemplate,
    getMasterSafeOf,
    isMasterWalletsFetched,
    stakingProgramId,
    additionalRequirements,
    chainId,
  ]);
};
