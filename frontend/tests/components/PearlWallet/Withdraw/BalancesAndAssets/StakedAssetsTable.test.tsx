import { render } from '@testing-library/react';

import { StakedAssetsTable } from '../../../../../components/PearlWallet/Withdraw/BalancesAndAssets/StakedAssetsTable';

jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../../config/providers', () => ({ providers: [] }));

jest.mock('next/image', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../../../../../components/AgentNft', () => ({
  AgentNft: () => <span>Agent NFT</span>,
}));

jest.mock('../../../../../components/ui', () => ({
  Table: jest.requireActual('../../../../../components/ui/Table').Table,
  Tooltip: jest.requireActual('../../../../../components/ui/tooltips/Tooltip')
    .Tooltip,
}));

const mockStakedAssets = [
  {
    agentName: 'Trader Agent',
    agentImgSrc: null,
    symbol: 'OLAS',
    amount: 100,
    configId: 'sc-1',
    chainId: 100,
  },
];

jest.mock('../../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => ({
    isLoading: false,
    balanceStatus: { status: 'fresh' },
    stakedAssets: mockStakedAssets,
  }),
}));

describe('StakedAssetsTable', () => {
  it('leaves the Agent column flexible, with Token at 140px and Amount at 200px (row 194b)', () => {
    const { container } = render(<StakedAssetsTable />);

    const cols = Array.from(container.querySelectorAll('colgroup col'));
    expect(cols).toHaveLength(3);
    expect((cols[0] as HTMLElement).style.width).toBe('');
    expect(cols[1]).toHaveStyle({ width: '140px' });
    expect(cols[2]).toHaveStyle({ width: '200px' });
  });

  it('has no bottom margin of its own (row 194a)', () => {
    const { container } = render(<StakedAssetsTable />);

    expect(container.querySelector('.mb-8')).not.toBeInTheDocument();
  });
});
