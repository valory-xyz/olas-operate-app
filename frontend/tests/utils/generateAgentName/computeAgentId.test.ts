import { EvmChainIdMap } from '../../../constants/chains';
import { computeAgentId } from '../../../utils/generateAgentName/computeAgentId';
import { ALL_EVM_CHAIN_IDS, INVALID_CHAIN_ID } from '../../helpers/factories';

describe('computeAgentId', () => {
  it('returns a bytes32 hex string (66 chars with 0x prefix)', () => {
    const result = computeAgentId(EvmChainIdMap.Gnosis, 1);
    expect(result).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('returns consistent results for same inputs', () => {
    const firstCall = computeAgentId(EvmChainIdMap.Base, 42);
    const secondCall = computeAgentId(EvmChainIdMap.Base, 42);
    expect(firstCall).toBe(secondCall);
  });

  it('returns different results for different token IDs', () => {
    const idForToken1 = computeAgentId(EvmChainIdMap.Gnosis, 1);
    const idForToken2 = computeAgentId(EvmChainIdMap.Gnosis, 2);
    expect(idForToken1).not.toBe(idForToken2);
  });

  it('returns different results for different chain IDs', () => {
    const idOnGnosis = computeAgentId(EvmChainIdMap.Gnosis, 1);
    const idOnBase = computeAgentId(EvmChainIdMap.Base, 1);
    expect(idOnGnosis).not.toBe(idOnBase);
  });

  it('works for all supported chains', () => {
    for (const chain of ALL_EVM_CHAIN_IDS) {
      expect(() => computeAgentId(chain, 1)).not.toThrow();
    }
  });

  // Computed independently, with Python's eth_abi and eth_utils.
  it.each([
    [
      EvmChainIdMap.Ethereum,
      '0x95c733630ee355da61bea2c3888d25613d935061af5f1dc69597924ad5560d3e',
    ],
    [
      EvmChainIdMap.Arbitrum,
      '0x020669b05410a3f8eda0216a1a16d43c6758f827159879d83513d47b2b8abea8',
    ],
    [
      EvmChainIdMap.Celo,
      '0xc147ec675a9353af127cd11d1e61cd2d6e8da192e80148072706f52db23588eb',
    ],
  ])('derives service 1 on chain %s from its ServiceRegistry', (chain, id) => {
    expect(computeAgentId(chain, 1)).toBe(id);
  });

  it('throws for unsupported chain ID', () => {
    expect(() => computeAgentId(INVALID_CHAIN_ID, 1)).toThrow(
      'Unsupported chainId 999',
    );
  });
});
