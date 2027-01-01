import { isAddress } from 'ethers/lib/utils';
import { toLower } from 'lodash';

import { AddressZero } from '@/constants/address';
import { Address } from '@/types/Address';

export const areAddressesEqual = (
  a1?: string | Address,
  a2?: string | Address,
) => {
  if (!a1 || !a2) return false;
  return toLower(a1) === toLower(a2);
};

export type AddressRefusal = 'zero' | 'no_prefix' | 'pearl_safe' | 'invalid';

/** Why funds can't be sent to this address, or `null` when they can. */
export const getAddressRefusal = (
  address: string,
  pearlSafes: Address[],
): AddressRefusal | null => {
  if (!address.startsWith('0x')) return 'no_prefix';
  if (!isAddress(address)) return 'invalid';
  if (areAddressesEqual(address, AddressZero)) return 'zero';
  if (pearlSafes.some((safe) => areAddressesEqual(address, safe))) {
    return 'pearl_safe';
  }
  return null;
};
