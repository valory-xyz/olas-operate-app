import { fireEvent, render, screen } from '@testing-library/react';

import {
  AboutAgent,
  ChainBadge,
  CompactIconButton,
  HomeChainLogo,
} from '../../../../../../components/MainPage/Home/Overview/AgentInfo';
import { AgentMap, AgentType } from '../../../../../../constants/agent';
import { EvmChainId, EvmChainIdMap } from '../../../../../../constants/chains';

jest.mock('../../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../../config/providers', () => ({ providers: [] }));

let mockHomeChainId: EvmChainId = EvmChainIdMap.Polygon;
let mockAgentType: AgentType | undefined;
jest.mock('../../../../../../hooks', () => ({
  ...jest.requireActual('../../../../../../hooks'),
  useServices: () => ({
    selectedAgentType: mockAgentType,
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

// jsdom ignores specificity, so read the styled rule instead of the computed padding.
const styledRulesOf = (element: Element) => {
  const css = Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent ?? '')
    .join('');
  return Array.from(element.classList)
    .filter((className) => !/^(ant|css)-/.test(className))
    .flatMap(
      (className) =>
        css.match(new RegExp(`\\.${className}[^{]*\\{[^}]*\\}`, 'g')) ?? [],
    )
    .join('\n');
};

describe('CompactIconButton', () => {
  it('is the small neutral button with 6 px padding and radius 8 (rows 133c-133e)', () => {
    render(<CompactIconButton>icon</CompactIconButton>);

    const button = screen.getByRole('button', { name: 'icon' });
    expect(button).toHaveClass('ant-btn-default', 'ant-btn-sm');
    const rules = styledRulesOf(button);
    expect(rules).toContain('padding:6px');
    expect(rules).toContain('border-radius:8px');
  });
});

describe('AboutAgent', () => {
  it('shows the 16 px Lucide info icon when compact (rows 133f, 133g)', () => {
    const { container } = render(<AboutAgent isCompact />);

    expect(container.querySelector('.anticon-info-circle')).toBeNull();
    const icon = container.querySelector('svg');
    expect(icon).toHaveAttribute('width', '16');
    expect(styledRulesOf(icon?.closest('button') as Element)).toContain(
      'padding:6px',
    );
  });

  it('keeps the old header its 20 px antd info icon and padding', () => {
    const { container } = render(<AboutAgent />);

    expect(container.querySelector('.anticon-info-circle')).not.toBeNull();
    expect(
      getComputedStyle(container.firstElementChild as Element).padding,
    ).toBe('8px');
  });

  describe('About Agent modal', () => {
    beforeEach(() => {
      mockAgentType = AgentMap.PettAi;
    });
    afterEach(() => {
      mockAgentType = undefined;
    });

    const openModal = () => {
      const { container } = render(<AboutAgent />);
      fireEvent.click(container.firstElementChild as Element);
    };

    it('opens from the compact info button too', () => {
      const { container } = render(<AboutAgent isCompact />);
      fireEvent.click(container.firstElementChild as Element);

      expect(
        screen.getByAltText('Your Autonomous AI Friend'),
      ).toBeInTheDocument();
    });

    it('rows 155a, 155b: 32 px top, no side inset, 24 px under the title', () => {
      openModal();

      const content = document.querySelector('.ant-modal-content');
      expect(content).toHaveStyle({
        paddingTop: '32px',
        paddingLeft: '0px',
        paddingRight: '0px',
        paddingBottom: '24px',
      });
      expect(document.querySelector('.ant-modal-header')).toHaveStyle({
        paddingLeft: '32px',
        paddingRight: '32px',
        marginBottom: '24px',
      });
    });

    it("row 155b: the illustration keeps its own ratio, past a step's height limit", () => {
      openModal();

      const image = screen.getByAltText('Your Autonomous AI Friend');
      expect(image).toHaveStyle({ width: '100%', maxHeight: 'none' });
    });

    it('rows 155c, 155e: 24 px between illustration and text, none under the nav', () => {
      openModal();

      const image = screen.getByAltText('Your Autonomous AI Friend');
      expect(image).toHaveStyle({ display: 'block' });
      // The block under the illustration holds the step text and the nav.
      const textBlock = image.closest('.ant-modal-body > div')
        ?.lastElementChild as HTMLElement;
      expect(textBlock).toHaveTextContent('Your Autonomous AI Friend');
      expect(textBlock).toHaveClass('pt-24');
      expect(textBlock).not.toHaveAttribute('style');
    });

    it('row 155d: middle-size arrow buttons with 20 px tabler chevrons', () => {
      openModal();

      const navButtons = document.querySelectorAll(
        '.ant-modal-body .ant-btn-icon-only',
      );
      expect(navButtons).toHaveLength(2);
      navButtons.forEach((button) => {
        expect(button).not.toHaveClass('ant-btn-lg');
        expect(button).not.toHaveAttribute('style');
        expect(button.querySelector('svg')).toHaveAttribute('width', '20');
        expect(button.querySelector('.anticon')).toBeNull();
      });
    });
  });
});
