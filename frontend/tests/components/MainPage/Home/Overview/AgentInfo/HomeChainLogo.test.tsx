import { render, screen } from '@testing-library/react';

import {
  ChainBadge,
  HomeChainLogo,
} from '../../../../../../components/MainPage/Home/Overview/AgentInfo';
import { EvmChainId, EvmChainIdMap } from '../../../../../../constants/chains';

jest.mock('../../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../../config/providers', () => ({ providers: [] }));

let mockHomeChainId: EvmChainId = EvmChainIdMap.Polygon;
jest.mock('../../../../../../hooks', () => ({
  ...jest.requireActual('../../../../../../hooks'),
  useServices: () => ({
    selectedAgentConfig: {
      displayName: 'Connect',
      evmHomeChainId: mockHomeChainId,
    },
  }),
}));

describe.each([
  ['HomeChainLogo', HomeChainLogo],
  ['ChainBadge', ChainBadge],
])('%s', (_, Logo) => {
  it("shows the home chain's logo", () => {
    mockHomeChainId = EvmChainIdMap.Polygon;
    render(<Logo />);

    const logo = screen.getByAltText('Polygon logo');
    expect(decodeURIComponent(logo.getAttribute('src') ?? '')).toContain(
      '/chains/polygon-chain.png',
    );
  });

  it('renders nothing for a chain Pearl has no config for', () => {
    mockHomeChainId = 999 as EvmChainId;
    const { container } = render(<Logo />);

    expect(container).toBeEmptyDOMElement();
  });
});
