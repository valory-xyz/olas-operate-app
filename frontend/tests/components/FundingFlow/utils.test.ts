import { constants } from 'ethers';

import {
  getChainImage,
  getChainNativeSymbol,
  getTokenMeta,
} from '../../../components/FundingFlow/utils';

const CELO_USDC = '0xcebA9300f2b948710d2653dD7B07f33A8B32118C';

describe('FundingFlow utils on Celo', () => {
  it("shows Celo's logo and its native CELO", () => {
    expect(getChainImage('celo')).toBe('/chains/celo-chain.png');
    expect(getChainNativeSymbol('celo')).toBe('CELO');
  });

  it("reads Celo's native and USDC metadata, not another chain's", () => {
    expect(getTokenMeta('celo', constants.AddressZero)).toEqual({
      symbol: 'CELO',
      decimals: 18,
    });
    expect(getTokenMeta('celo', CELO_USDC)).toEqual({
      symbol: 'USDC',
      decimals: 6,
    });
  });

  it('knows no token on a chain it has no id for', () => {
    expect(getChainImage('unknown_chain' as 'celo')).toBeUndefined();
    expect(getTokenMeta('unknown_chain' as 'celo', CELO_USDC)).toBeNull();
  });
});
