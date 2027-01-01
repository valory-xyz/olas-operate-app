import { AddressZero } from '../../constants/address';
import { areAddressesEqual, getAddressRefusal } from '../../utils/address';
import {
  BACKUP_SIGNER_ADDRESS,
  DEFAULT_EOA_ADDRESS,
} from '../helpers/factories';

describe('areAddressesEqual', () => {
  it('returns true for identical addresses', () => {
    expect(areAddressesEqual(DEFAULT_EOA_ADDRESS, DEFAULT_EOA_ADDRESS)).toBe(
      true,
    );
  });

  it('returns true for addresses differing only in case', () => {
    expect(
      areAddressesEqual(DEFAULT_EOA_ADDRESS, DEFAULT_EOA_ADDRESS.toLowerCase()),
    ).toBe(true);
  });

  it('returns false for different addresses', () => {
    expect(areAddressesEqual(DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS)).toBe(
      false,
    );
  });

  it('returns false when first address is undefined', () => {
    expect(areAddressesEqual(undefined, DEFAULT_EOA_ADDRESS)).toBe(false);
  });

  it('returns false when second address is undefined', () => {
    expect(areAddressesEqual(DEFAULT_EOA_ADDRESS, undefined)).toBe(false);
  });

  it('returns false when both addresses are undefined', () => {
    expect(areAddressesEqual(undefined, undefined)).toBe(false);
  });

  it('returns false when first address is empty string', () => {
    expect(areAddressesEqual('', DEFAULT_EOA_ADDRESS)).toBe(false);
  });

  it('returns false when second address is empty string', () => {
    expect(areAddressesEqual(DEFAULT_EOA_ADDRESS, '')).toBe(false);
  });
});

describe('getAddressRefusal', () => {
  const PEARL_SAFE = '0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B';
  const EXTERNAL = '0x1111111111111111111111111111111111111111';

  it.each([
    ['zero', AddressZero],
    ['no_prefix', EXTERNAL.slice(2)],
    ['no_prefix', 'vitalik.eth'],
    ['no_prefix', ''],
    ['invalid', EXTERNAL.slice(0, -1)],
    ['invalid', `${EXTERNAL} `],
    ['invalid', '0xaB5801a7D398351b8bE11C439e05C5B3259aeC9B'],
    ['pearl_safe', PEARL_SAFE],
    ['pearl_safe', PEARL_SAFE.toLowerCase()],
  ])('gives %s for "%s"', (refusal, address) => {
    expect(getAddressRefusal(address, [PEARL_SAFE])).toBe(refusal);
  });

  it('accepts any other address', () => {
    expect(getAddressRefusal(EXTERNAL, [PEARL_SAFE])).toBeNull();
  });
});
