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
import { EvmChainIdMap } from '../../../../../constants/chains';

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
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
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
  const Passthrough = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    CardFlex: Passthrough,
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

/** The visible switcher, not its hidden measuring copy. */
const visibleTabs = (container: HTMLElement) =>
  container.querySelectorAll<HTMLElement>(
    '.ant-segmented:not([aria-hidden="true"] .ant-segmented) .ant-segmented-item',
  );

const renderWith = (
  chains: WalletChain[],
  walletChainId = chains[0].chainId,
) => {
  mockUsePearlWallet.mockReturnValue({
    chains,
    walletChainId,
    onWalletChainChange: jest.fn(),
    onReset: jest.fn(),
    masterSafeAddress: null,
  });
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
    expect(within(tabs[1]).getByText('Celo')).toBeInTheDocument();
    expect(within(tabs[1]).getByAltText('Celo')).toBeInTheDocument();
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
      expect(
        within(tab).getByAltText(ALL_CHAINS[index].chainName),
      ).toBeInTheDocument();
      expect(within(tab).queryByText(ALL_CHAINS[index].chainName)).toBeNull();
    });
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

  it('shows no tooltip in name mode', async () => {
    const { container } = renderWith(ALL_CHAINS.slice(0, 2));

    fireEvent.mouseEnter(
      within(visibleTabs(container)[1]).getByAltText('Celo'),
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('names the selected chain in the first title and keeps the other titles', () => {
    renderWith(ALL_CHAINS.slice(0, 3), EvmChainIdMap.Robinhood);

    expect(
      screen.getByText('Available Assets on Robinhood'),
    ).toBeInTheDocument();
    expect(screen.getByText('Staked Assets')).toBeInTheDocument();
    expect(screen.getByText('Transaction History')).toBeInTheDocument();
  });

  it('updates the title when the selected chain changes', () => {
    const chains = ALL_CHAINS.slice(0, 2);
    const { rerender } = renderWith(chains, EvmChainIdMap.Ethereum);
    expect(
      screen.getByText('Available Assets on Ethereum'),
    ).toBeInTheDocument();

    mockUsePearlWallet.mockReturnValue({
      chains,
      walletChainId: EvmChainIdMap.Celo,
      onWalletChainChange: jest.fn(),
      onReset: jest.fn(),
      masterSafeAddress: null,
    });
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
