import { utils } from 'ethers';

import { EvmChainId } from '@/constants';
import { SERVICE_REGISTRY_ADDRESSES } from '@/constants/serviceRegistry';

const abi = utils.defaultAbiCoder;

/**
 * Matches:
 * keccak256(
 *   abi.encode(
 *     keccak256(bytes(string.concat("eip155:", Strings.toString(chainId)))),
 *     serviceRegistryContract,
 *     tokenId
 *   )
 * )
 *
 * In this implementation:
 * - caip2      = `eip155:${chainId}`
 * - caip2Hash  = keccak256(bytes(caip2))
 * - encoded    = abi.encode(bytes32 caip2Hash, address serviceRegistryContract, uint256 tokenId)
 *
 * NOTE: This is abi.encode (NOT encodePacked), so we use AbiCoder.encode.
 */
export function computeAgentId(chainId: EvmChainId, tokenId: number): string {
  const serviceRegistryContract = SERVICE_REGISTRY_ADDRESSES[chainId];
  if (!serviceRegistryContract) {
    throw new Error(`Unsupported chainId ${chainId} for computeAgentId`);
  }

  const caip2 = `eip155:${chainId}`;
  const caip2Hash = utils.keccak256(utils.toUtf8Bytes(caip2));
  const registry = utils.getAddress(serviceRegistryContract);

  const encoded = abi.encode(
    ['bytes32', 'address', 'uint256'],
    [caip2Hash, registry, tokenId],
  );

  return utils.keccak256(encoded);
}
