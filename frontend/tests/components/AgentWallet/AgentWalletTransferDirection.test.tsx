import { render, screen } from '@testing-library/react';

import { AgentWalletTransferDirection } from '../../../components/AgentWallet/AgentWalletTransferDirection';

jest.mock('../../../components/AgentWallet/AgentWalletProvider', () => ({
  useAgentWallet: () => ({
    agentName: 'Trader Agent',
    agentImgSrc: '/agent-trader-icon.png',
  }),
}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <span>{`${alt} image`}</span>,
}));

const sideOf = (label: string) => screen.getByText(label).parentElement;

describe('AgentWalletTransferDirection', () => {
  it('goes from the Pearl Wallet to the agent, with the image on the agent side', () => {
    render(<AgentWalletTransferDirection isToAgent />);

    expect(sideOf('From')).toHaveTextContent('From Pearl Wallet');
    expect(sideOf('To')).toHaveTextContent('ToTrader Agent imageTrader Agent');
  });

  it('goes from the agent to the Pearl Wallet, with the image on the agent side', () => {
    render(<AgentWalletTransferDirection isToAgent={false} />);

    expect(sideOf('From')).toHaveTextContent(
      'FromTrader Agent imageTrader Agent',
    );
    expect(sideOf('To')).toHaveTextContent('To Pearl Wallet');
  });
});
