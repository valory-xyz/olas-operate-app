import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { act } from 'react';

import { WalletChain } from '../../../../../components/PearlWallet/types';
import { BalancesAndAssets } from '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/BalancesAndAssets';
import { EvmChainId, EvmChainIdMap } from '../../../../../constants/chains';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../../../../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../config/providers', () => ({ providers: [] }));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt, width }: { alt: string; width?: number }) => (
    <img alt={alt} width={width} />
  ),
}));

jest.mock('../../../../../components/ui', () => {
  const { Segmented } = jest.requireActual(
    '../../../../../components/ui/Segmented',
  );
  const { Tooltip } = jest.requireActual(
    '../../../../../components/ui/tooltips/Tooltip',
  );
  const { ChainLogo } = jest.requireActual(
    '../../../../../components/ui/ChainLogo',
  );
  const CardFlex = ({
    children,
    $padding,
  }: {
    children?: React.ReactNode;
    $padding?: string;
  }) => <div data-padding={$padding}>{children}</div>;
  return {
    CardFlex,
    ChainLogo,
    InfoTooltip: () => null,
    Segmented,
    Tooltip,
    WalletsTooltip: () => null,
  };
});

jest.mock(
  '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/AvailableAssetsTable',
  () => ({ AvailableAssetsTable: () => null }),
);
jest.mock(
  '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/StakedAssetsTable',
  () => ({ StakedAssetsTable: () => null }),
);
jest.mock(
  '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/LowPearlWalletBalanceAlert',
  () => ({ LowPearlWalletBalanceAlert: () => null }),
);
jest.mock('../../../../../components/PearlWallet/History', () => ({
  TransactionHistory: () => <h5>Transaction History</h5>,
}));

const mockUsePearlWallet = jest.fn();
jest.mock('../../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockUsePearlWallet(),
}));
jest.mock('../../../../../hooks', () => ({
  useMasterWalletContext: () => ({ masterEoa: undefined }),
}));

const ALL_CHAINS: WalletChain[] = [
  { chainId: EvmChainIdMap.Ethereum, chainName: 'Ethereum' },
  { chainId: EvmChainIdMap.Celo, chainName: 'Celo' },
  { chainId: EvmChainIdMap.Arbitrum, chainName: 'Arbitrum' },
  { chainId: EvmChainIdMap.Optimism, chainName: 'Optimism' },
  { chainId: EvmChainIdMap.Base, chainName: 'Base' },
  { chainId: EvmChainIdMap.Polygon, chainName: 'Polygon' },
  { chainId: EvmChainIdMap.Gnosis, chainName: 'Gnosis' },
  { chainId: EvmChainIdMap.Robinhood, chainName: 'Robinhood' },
  { chainId: EvmChainIdMap.Mode, chainName: 'Mode' },
];

// jsdom has no layout: the copy inside the aria-hidden clip reports namedWidth, the row availableWidth.
const layout = { namedWidth: 300, availableWidth: 744 };
const isNamedCopy = (element: Element) =>
  element.parentElement?.getAttribute('aria-hidden') === 'true';
const isRow = (element: Element) =>
  !!element.querySelector(':scope > [aria-hidden="true"]');

let observers: { callback: () => void; observed: Element[] }[] = [];

beforeAll(() => {
  global.ResizeObserver = class {
    private entry: { callback: () => void; observed: Element[] };
    constructor(callback: ResizeObserverCallback) {
      this.entry = { callback: () => callback([], this), observed: [] };
      observers.push(this.entry);
    }
    observe(element: Element) {
      this.entry.observed.push(element);
    }
    unobserve() {}
    disconnect() {
      this.entry.observed = [];
    }
  };
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (isNamedCopy(this)) return layout.namedWidth;
      if (isRow(this)) return layout.availableWidth;
      return 0;
    },
  });
});

/** Fires only the observers watching the element whose width changed. */
const resize = (widths: Partial<typeof layout>) =>
  act(() => {
    Object.assign(layout, widths);
    const changed = widths.namedWidth === undefined ? isRow : isNamedCopy;
    observers
      .filter(({ observed }) => observed.some(changed))
      .forEach(({ callback }) => callback());
  });

const hiddenCopyTabs = (container: HTMLElement) =>
  container.querySelectorAll<HTMLElement>(
    '[aria-hidden="true"] .ant-segmented-item',
  );

/** The hidden copy must stay named in either mode, or the measured width would follow the mode. */
const expectHiddenCopyNamed = (container: HTMLElement, chainName: string) => {
  const hiddenTabs = Array.from(hiddenCopyTabs(container));
  expect(hiddenTabs.some((tab) => within(tab).queryByText(chainName))).toBe(
    true,
  );
  hiddenTabs.forEach((tab) => expect(getComputedStyle(tab).width).toBe(''));
};

/** The visible switcher, not its hidden measuring copy. */
const visibleTabs = (container: HTMLElement) =>
  container.querySelectorAll<HTMLElement>(
    '.ant-segmented:not([aria-hidden="true"] .ant-segmented) .ant-segmented-item',
  );

const mockWallet = (chains: WalletChain[], walletChainId: EvmChainId) =>
  mockUsePearlWallet.mockReturnValue({
    chains,
    walletChainId,
    onWalletChainChange: jest.fn(),
    onReset: jest.fn(),
    masterSafeAddress: null,
    balanceStatus: { status: 'fresh' },
  });

const renderWith = (
  chains: WalletChain[],
  walletChainId = chains[0].chainId,
) => {
  mockWallet(chains, walletChainId);
  return render(
    <BalancesAndAssets onWithdraw={jest.fn()} onDeposit={jest.fn()} />,
  );
};

describe('BalancesAndAssets chain tabs', () => {
  beforeEach(() => {
    observers = [];
    Object.assign(layout, { namedWidth: 300, availableWidth: 744 });
  });

  it('shows no tabs and the plain title for one chain', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 1));

    expect(container.querySelector('.ant-segmented')).toBeNull();
    expect(screen.getByText('Available Assets')).toBeInTheDocument();
  });

  it('shows icon and name while the named tabs fit', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));

    const tabs = visibleTabs(container);
    expect(tabs).toHaveLength(2);
    expect(getComputedStyle(tabs[1]).width).toBe('');
    expect(within(tabs[1]).getByText('Celo')).toBeInTheDocument();
    expect(within(tabs[1]).getByAltText('Celo')).toBeInTheDocument();
  });

  it('takes the tab label colour for the chain name (row 72d)', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));
    const name = within(visibleTabs(container)[1]).getByText('Celo');
    expect(name).not.toHaveClass('ant-typography');
  });

  it.each([
    ['named', 100],
    ['icon-only', 900],
  ])('shows a 20 px chain logo in %s tabs (row 72c)', (_, namedWidth) => {
    layout.namedWidth = namedWidth;
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));
    expect(
      within(visibleTabs(container)[1]).getByAltText('Celo'),
    ).toHaveAttribute('width', '20');
  });

  it('centres the icon-only logo in a 40 px box, so the tab is as high as a named one (row 72c)', () => {
    layout.namedWidth = 900;
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));

    const box = within(visibleTabs(container)[1]).getByAltText('Celo')
      .parentElement as HTMLElement;
    const style = getComputedStyle(box);
    expect(style).toMatchObject({
      display: 'flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      height: '40px',
      paddingTop: '8px',
      paddingBottom: '8px',
    });
  });

  it('shows every tab as an icon when the named tabs are wider than the row', () => {
    layout.namedWidth = 900;
    const { container } = renderWith(ALL_CHAINS);

    const tabs = visibleTabs(container);
    expect(tabs).toHaveLength(9);
    expect(tabs[0].closest('.ant-segmented')).not.toHaveClass(
      'ant-segmented-block',
    );
    tabs.forEach((tab, index) => {
      expect(getComputedStyle(tab).width).toBe('52px');
      expect(
        within(tab).getByAltText(ALL_CHAINS[index].chainName),
      ).toBeInTheDocument();
      expect(within(tab).queryByText(ALL_CHAINS[index].chainName)).toBeNull();
    });
    expectHiddenCopyNamed(container, ALL_CHAINS[0].chainName);
  });

  it('flips to icons when the row narrows and back to names when it widens', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 3));
    expect(
      within(visibleTabs(container)[0]).getByText('Ethereum'),
    ).toBeTruthy();

    resize({ availableWidth: 299 });
    expect(
      within(visibleTabs(container)[0]).queryByText('Ethereum'),
    ).toBeNull();
    expectHiddenCopyNamed(container, 'Ethereum');

    resize({ availableWidth: 300 });
    expect(
      within(visibleTabs(container)[0]).getByText('Ethereum'),
    ).toBeTruthy();
  });

  it('flips to icons when the named tabs grow past an unchanged row', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 3));

    resize({ namedWidth: 745 });

    expect(
      within(visibleTabs(container)[0]).queryByText('Ethereum'),
    ).toBeNull();
  });

  it('shows the chain name in a tooltip on hovering an icon-only tab, selected or not', async () => {
    layout.namedWidth = 900;
    const { container } = renderWith(ALL_CHAINS, EvmChainIdMap.Celo);
    const tabs = visibleTabs(container);

    fireEvent.mouseEnter(within(tabs[1]).getByAltText('Celo'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Celo');

    fireEvent.mouseEnter(within(tabs[0]).getByAltText('Ethereum'));
    await waitFor(() =>
      expect(
        screen.getAllByRole('tooltip').map((tooltip) => tooltip.textContent),
      ).toContain('Ethereum'),
    );
  });

  it('rounds the one-line chain-name tooltip to 10 px (row 17d)', async () => {
    layout.namedWidth = 900;
    const { container } = renderWith(ALL_CHAINS, EvmChainIdMap.Celo);

    fireEvent.mouseEnter(
      within(visibleTabs(container)[1]).getByAltText('Celo'),
    );
    await screen.findByRole('tooltip');
    await waitFor(() =>
      expect(
        document.querySelector<HTMLElement>('.ant-tooltip-inner')?.style
          .borderRadius,
      ).toBe('10px'),
    );
  });

  it('lets the whole icon tab, padding included, trigger the tooltip', () => {
    layout.namedWidth = 900;
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));
    const label = visibleTabs(container)[1].querySelector(
      '.ant-segmented-item-label',
    ) as HTMLElement;
    const trigger = within(label).getByAltText('Celo').parentElement!;

    expect(trigger.parentElement).toBe(label);
    expect(getComputedStyle(label).paddingTop).toBe('0px');
    expect(getComputedStyle(trigger)).toMatchObject({
      width: '100%',
      paddingTop: '8px',
      paddingBottom: '8px',
    });
  });

  it('shows no tooltip in name mode', () => {
    jest.useFakeTimers();
    try {
      const { container } = renderWith(ALL_CHAINS.slice(0, 2));

      fireEvent.mouseEnter(
        within(visibleTabs(container)[1]).getByAltText('Celo'),
      );
      act(() => {
        jest.advanceTimersByTime(1000);
      });

      expect(screen.queryByRole('tooltip')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('names the selected chain in the first title and keeps the other titles', () => {
    const { container } = renderWith(
      ALL_CHAINS.slice(0, 3),
      EvmChainIdMap.Celo,
    );

    const selectedTab = Array.from(visibleTabs(container)).find((tab) =>
      tab.classList.contains('ant-segmented-item-selected'),
    )!;
    expect(within(selectedTab).getByText('Celo')).toBeInTheDocument();
    expect(screen.getByText('Available Assets on Celo')).toBeInTheDocument();
    expect(screen.getByText('Staked Assets')).toBeInTheDocument();
    expect(screen.getByText('Transaction History')).toBeInTheDocument();
  });

  it('updates the title when the selected chain changes', () => {
    const chains = ALL_CHAINS.slice(0, 2);
    const { rerender } = renderWith(chains, EvmChainIdMap.Ethereum);
    expect(
      screen.getByText('Available Assets on Ethereum'),
    ).toBeInTheDocument();

    mockWallet(chains, EvmChainIdMap.Celo);
    rerender(
      <BalancesAndAssets onWithdraw={jest.fn()} onDeposit={jest.fn()} />,
    );

    expect(screen.getByText('Available Assets on Celo')).toBeInTheDocument();
  });

  it('switches chain on clicking a tab', () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));
    const { onWalletChainChange } =
      mockUsePearlWallet.mock.results.at(-1)!.value;

    fireEvent.click(within(visibleTabs(container)[1]).getByRole('radio'));

    expect(onWalletChainChange).toHaveBeenCalledWith(EvmChainIdMap.Celo);
  });
});

describe('BalancesAndAssets asset cards', () => {
  const cardOf = (title: string) =>
    screen.getByText(title).closest('h5')!.parentElement!.nextElementSibling;

  it('pads the Available Assets card 24 px with 16 px at the bottom (row 193a)', () => {
    renderWith(ALL_CHAINS.slice(0, 1));
    expect(cardOf('Available Assets')).toHaveAttribute(
      'data-padding',
      '24px 24px 16px',
    );
  });

  it('pads the Staked Assets card 16 px top and bottom, 24 px at the sides (row 194a)', () => {
    renderWith(ALL_CHAINS.slice(0, 1));
    expect(cardOf('Staked Assets')).toHaveAttribute(
      'data-padding',
      '16px 24px',
    );
  });
});

describe('BalancesAndAssets header card', () => {
  it('keeps at least 80 px between the title block and the buttons (row 191b)', () => {
    renderWith(ALL_CHAINS.slice(0, 1));
    const buttons = screen.getByRole('button', {
      name: 'Withdraw',
    }).parentElement;
    expect(buttons?.parentElement).toHaveStyle({ gap: '80px' });
  });
});
