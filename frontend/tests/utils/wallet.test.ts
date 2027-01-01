/* eslint-disable @typescript-eslint/no-var-requires */
import {
  ETHEREUM_TOKEN_CONFIG,
  GNOSIS_TOKEN_CONFIG,
  POLYGON_TOKEN_CONFIG,
} from '../../config/tokens';
import { AddressZero } from '../../constants/address';
import { Address } from '../../types/Address';
import { TokenAmounts } from '../../types/Wallet';
import { getTokenDetails, tokenBalancesToSentence } from '../../utils/wallet';
import { UNKNOWN_TOKEN_ADDRESS } from '../helpers/factories';

jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

describe('tokenBalancesToSentence', () => {
  it('returns empty string for empty object', () => {
    expect(tokenBalancesToSentence({})).toBe('');
  });

  it('returns empty string when all amounts are zero', () => {
    const amounts: TokenAmounts = {
      ETH: { amount: 0 },
      OLAS: { amount: 0 },
    };
    expect(tokenBalancesToSentence(amounts)).toBe('');
  });

  it('formats single token', () => {
    const amounts: TokenAmounts = { ETH: { amount: 0.5 } };
    expect(tokenBalancesToSentence(amounts)).toBe('0.5000 ETH');
  });

  it('formats two tokens with "and"', () => {
    const amounts: TokenAmounts = {
      ETH: { amount: 0.5 },
      XDAI: { amount: 100 },
    };
    expect(tokenBalancesToSentence(amounts)).toBe(
      '0.5000 ETH and 100.0000 XDAI',
    );
  });

  it('formats three or more tokens with commas and "and"', () => {
    const amounts: TokenAmounts = {
      ETH: { amount: 0.5 },
      XDAI: { amount: 100 },
      OLAS: { amount: 25 },
    };
    expect(tokenBalancesToSentence(amounts)).toBe(
      '0.5000 ETH, 100.0000 XDAI and 25.0000 OLAS',
    );
  });

  it('filters out zero amounts from mixed input', () => {
    const amounts: TokenAmounts = {
      ETH: { amount: 0 },
      OLAS: { amount: 10 },
    };
    expect(tokenBalancesToSentence(amounts)).toBe('10.0000 OLAS');
  });

  it('formats with up to 4 decimal places (truncates extra)', () => {
    const amounts: TokenAmounts = {
      ETH: { amount: 0.123456789 },
    };
    expect(tokenBalancesToSentence(amounts)).toBe('0.1235 ETH');
  });
});

describe('getTokenDetails', () => {
  it('returns native gas token for AddressZero on Gnosis', () => {
    const result = getTokenDetails(AddressZero, GNOSIS_TOKEN_CONFIG);
    expect(result).toEqual({ symbol: 'XDAI', decimals: 18 });
  });

  it('returns native gas token for AddressZero on Ethereum', () => {
    const result = getTokenDetails(AddressZero, ETHEREUM_TOKEN_CONFIG);
    expect(result).toEqual({ symbol: 'ETH', decimals: 18 });
  });

  it('defaults to ETH/18 when chain has no native token', () => {
    const emptyConfig = {};
    const result = getTokenDetails(AddressZero, emptyConfig);
    expect(result).toEqual({ symbol: 'ETH', decimals: 18 });
  });

  it('finds OLAS by address on Gnosis (case-insensitive)', () => {
    const olasAddress = GNOSIS_TOKEN_CONFIG.OLAS!.address!;
    const result = getTokenDetails(olasAddress as Address, GNOSIS_TOKEN_CONFIG);
    expect(result?.symbol).toBe('OLAS');
    expect(result?.decimals).toBe(18);
  });

  it('finds USDC.e by address on Gnosis', () => {
    const usdceAddress = GNOSIS_TOKEN_CONFIG['USDC.e']!.address!;
    const result = getTokenDetails(
      usdceAddress as Address,
      GNOSIS_TOKEN_CONFIG,
    );
    expect(result?.symbol).toBe('USDC.e');
    expect(result?.decimals).toBe(6);
  });

  it('returns undefined for unknown token address', () => {
    const unknownAddress = UNKNOWN_TOKEN_ADDRESS;
    const result = getTokenDetails(unknownAddress, GNOSIS_TOKEN_CONFIG);
    expect(result).toBeUndefined();
  });

  it('finds OLAS by address on Polygon', () => {
    const olasAddress = POLYGON_TOKEN_CONFIG.OLAS!.address!;
    const result = getTokenDetails(
      olasAddress as Address,
      POLYGON_TOKEN_CONFIG,
    );
    expect(result?.symbol).toBe('OLAS');
  });
});
