import { render, screen } from '@testing-library/react';

import { SettingsDrawer } from '../../../components/SettingsPage/SettingsDrawer';
import { MiddlewareChainMap } from '../../../constants/chains';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../config/providers', () => ({ providers: [] }));

const mockServices = jest.fn();
jest.mock('../../../hooks', () => ({
  useMasterWalletContext: () => ({ masterEoa: undefined }),
  useServices: () => ({ services: mockServices() }),
}));

jest.mock('../../../components/SettingsPage/useSettingsDrawer', () => ({
  useSettingsDrawer: () => ({
    data: { eoa_topups: {}, eoa_thresholds: {} },
    isLoading: false,
  }),
}));

describe('SettingsDrawer', () => {
  it.each([
    [MiddlewareChainMap.ARBITRUM_ONE, 'Arbitrum', '/chains/arbitrum-chain.png'],
    [MiddlewareChainMap.GNOSIS, 'Gnosis', '/chains/gnosis-chain.png'],
  ])(
    'shows the %s logo for a service on that chain',
    (homeChain, chainName, src) => {
      mockServices.mockReturnValue([{ home_chain: homeChain }]);

      render(<SettingsDrawer isDrawerOpen onClose={jest.fn()} />);

      const logo = screen.getByAltText(`${chainName} logo`);
      expect(decodeURIComponent(logo.getAttribute('src') ?? '')).toContain(src);
    },
  );
});
