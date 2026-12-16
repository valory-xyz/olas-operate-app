import { render, screen } from '@testing-library/react';
import React from 'react';

import { useAgentWallet } from '../../../../components/AgentWallet/AgentWalletProvider';
import { ChainAndAmountOverview } from '../../../../components/AgentWallet/Withdraw/ChainAndAmountOverview';
import { useBalanceContext } from '../../../../hooks';
import { styledRulesOf } from '../../../helpers/styledRules';

jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: jest.fn(),
}));

jest.mock('../../../../hooks', () => ({
  useBalanceContext: jest.fn(),
  useServices: () => ({ selectedService: { service_config_id: 'sc-1' } }),
}));

jest.mock('../../../../components/AgentNft', () => ({
  AgentNft: ({ justify }: { justify?: string }) => (
    <div data-testid="agent-nft" data-justify={justify} />
  ),
}));

jest.mock('../../../../components/ui', () => ({
  BackButton: () => <button>Back</button>,
  CardFlex: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Divider: () => <hr />,
  SmallInputSkeleton: jest.requireActual(
    '../../../../components/ui/SmallInputSkeleton',
  ).SmallInputSkeleton,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  WalletTransferDirection: jest.requireActual(
    '../../../../components/ui/WalletTransferDirection',
  ).WalletTransferDirection,
}));

const mockUseAgentWallet = useAgentWallet as jest.Mock;
const mockUseBalanceContext = useBalanceContext as jest.Mock;

const renderOverview = ({ isBalanceLoading = false } = {}) => {
  mockUseAgentWallet.mockReturnValue({
    agentName: 'Trader Agent',
    agentImgSrc: null,
    walletChainId: undefined,
    availableAssets: [
      { symbol: 'XDAI', amount: 1.5 },
      { symbol: 'OLAS', amount: 2 },
    ],
  });
  mockUseBalanceContext.mockReturnValue({
    isLoading: isBalanceLoading,
    getStakedOlasBalanceByServiceConfigId: () => 3,
  });
  return render(
    <ChainAndAmountOverview onBack={jest.fn()} onWithdraw={jest.fn()} />,
  );
};

describe('ChainAndAmountOverview', () => {
  it('sets the description in the neutral secondary colour (row 217a)', () => {
    renderOverview();

    expect(screen.getByText(/Your OLAS will be unstaked/)).toHaveClass(
      'text-neutral-secondary',
    );
  });

  it('sets both wallet names in the neutral secondary colour at weight 500 (rows 217b-217c)', () => {
    renderOverview();

    [
      screen.getByText('Trader Agent'),
      screen.getByText('Pearl Wallet'),
    ].forEach((name) =>
      expect(name).toHaveClass('font-weight-500', 'text-neutral-secondary'),
    );
  });

  it('returns the funds from the agent to the Pearl Wallet', () => {
    renderOverview();

    expect(screen.getByText('To').parentElement).toHaveTextContent(
      'To Pearl Wallet',
    );
  });

  it('spaces the Agent Wallet token rows 12px apart (row 217d)', () => {
    renderOverview();

    const row = screen.getByText('1.5000 XDAI').parentElement as HTMLElement;
    expect(row.parentElement).toHaveStyle({ gap: '12px' });
  });

  it('shows each Agent Wallet amount and symbol as one text (row 217e)', () => {
    renderOverview();

    expect(screen.getByText('1.5000 XDAI')).toBeInTheDocument();
    expect(screen.getByText('2.0000 OLAS')).toBeInTheDocument();
  });

  it('draws the staking info icon at 20px, 8px from its label (row 217f)', () => {
    renderOverview();

    const label = screen.getByText('Assets from staking contract');
    const icon = label.parentElement?.querySelector(
      '.anticon-info-circle',
    ) as HTMLElement;
    expect(styledRulesOf(icon)).toContain('font-size:20px');
    expect(label.parentElement).toHaveStyle({ gap: '8px' });
  });

  it('left-aligns the Agent NFT row (row 217g)', () => {
    renderOverview();

    expect(screen.getByTestId('agent-nft')).toHaveAttribute(
      'data-justify',
      'flex-start',
    );
  });

  it('keeps the staked OLAS skeleton 80px wide (row 217h)', () => {
    const { container } = renderOverview({ isBalanceLoading: true });

    const skeleton = container.querySelector('.ant-skeleton') as HTMLElement;
    const rules = styledRulesOf(skeleton);
    expect(rules).toMatch(
      /(\.[\w-]+){3} \.ant-skeleton-input\{width:80px;min-width:80px;\}/,
    );
  });
});
