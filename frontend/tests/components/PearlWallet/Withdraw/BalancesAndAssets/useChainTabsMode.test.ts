import { getChainTabsMode } from '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/useChainTabsMode';

describe('getChainTabsMode', () => {
  it.each([
    { namedWidth: 300, availableWidth: 744, expected: 'names' },
    { namedWidth: 744, availableWidth: 744, expected: 'names' },
    { namedWidth: 745, availableWidth: 744, expected: 'icons' },
    { namedWidth: 900, availableWidth: 600, expected: 'icons' },
  ])(
    'returns $expected for named $namedWidth px in $availableWidth px',
    ({ namedWidth, availableWidth, expected }) => {
      expect(getChainTabsMode(namedWidth, availableWidth)).toBe(expected);
    },
  );
});
