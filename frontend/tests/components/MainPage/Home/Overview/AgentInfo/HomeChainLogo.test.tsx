import { render, screen } from '@testing-library/react';

import {
  AboutAgent,
  ChainBadge,
  CompactIconButton,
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

describe('CompactIconButton', () => {
  it('is the small neutral button: 6 px padding, radius 8, bevel, no border (rows 133c-133e)', () => {
    const { container } = render(<CompactIconButton>icon</CompactIconButton>);

    const style = getComputedStyle(container.firstElementChild as Element);
    expect(style.padding).toBe('6px');
    expect(style.borderRadius).toBe('8px');
    expect(style.boxShadow).toBe('var(--bevel-neutral-default)');
    expect(style.borderStyle).toBe('');
  });
});

describe('AboutAgent', () => {
  it('shows the 16 px Lucide info icon when compact (rows 133f, 133g)', () => {
    const { container } = render(<AboutAgent isCompact />);

    expect(container.querySelector('.anticon-info-circle')).toBeNull();
    const icon = container.querySelector('svg');
    expect(icon).toHaveAttribute('width', '16');
    expect(getComputedStyle(icon?.parentElement as Element).padding).toBe(
      '6px',
    );
  });

  it('keeps the old header its 20 px antd info icon and padding', () => {
    const { container } = render(<AboutAgent />);

    expect(container.querySelector('.anticon-info-circle')).not.toBeNull();
    expect(
      getComputedStyle(container.firstElementChild as Element).padding,
    ).toBe('8px');
  });
});
