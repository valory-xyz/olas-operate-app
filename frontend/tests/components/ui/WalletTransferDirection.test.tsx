import { render, screen } from '@testing-library/react';

import { WalletTransferDirection } from '../../../components/ui/WalletTransferDirection';

describe('WalletTransferDirection', () => {
  it('sets each wallet name in the neutral secondary colour at weight 500', () => {
    render(
      <WalletTransferDirection from="Pearl Wallet" to="External Wallet" />,
    );

    for (const name of ['Pearl Wallet', 'External Wallet']) {
      expect(screen.getByText(name)).toHaveClass(
        'font-weight-500',
        'text-neutral-secondary',
      );
    }
  });

  it('keeps a side without an image as one line of text', () => {
    render(
      <WalletTransferDirection from="Pearl Wallet" to="External Wallet" />,
    );

    const side = screen.getByText('To').parentElement;
    expect(side).not.toHaveClass('ant-flex');
    expect(side).toHaveTextContent('To External Wallet');
  });

  it('lays out a side with an image as a centred row, 8 px apart', () => {
    render(
      <WalletTransferDirection
        from="Trader"
        fromExtra={<span>Trader logo</span>}
        to="Pearl Wallet"
      />,
    );

    const side = screen.getByText('From').parentElement;
    expect(side).toHaveClass('ant-flex', 'ant-flex-align-center');
    expect(side).toHaveStyle({ gap: '8px' });
    expect(side).toContainElement(screen.getByText('Trader logo'));
  });
});
