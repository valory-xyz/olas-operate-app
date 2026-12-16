import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------
import { CopyAddress } from '../../../components/ui/CopyAddress';
import { DEFAULT_EOA_ADDRESS } from '../../helpers/factories';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../config/providers', () => ({ providers: [] }));

const mockCopyToClipboard = jest.fn(() => Promise.resolve());
const mockMessageSuccess = jest.fn();

jest.mock('../../../utils', () => ({
  // @ts-expect-error mock passthrough
  copyToClipboard: (...args: unknown[]) => mockCopyToClipboard(...args),
}));

jest.mock('antd', () => {
  const actual = jest.requireActual('antd');
  return {
    ...actual,
    message: {
      ...actual.message,
      success: (...args: unknown[]) => mockMessageSuccess(...args),
    },
  };
});

jest.mock('react-icons/tb', () => ({
  TbCopy: ({ size }: { size?: number }) => (
    <span data-testid="tb-copy" data-size={size}>
      copy
    </span>
  ),
  TbQrcode: ({ size }: { size?: number }) => (
    <span data-testid="tb-qrcode" data-size={size}>
      qr
    </span>
  ),
  TbWallet: () => <span data-testid="tb-wallet">wallet</span>,
}));

describe('CopyAddress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the address text', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(screen.getByText(DEFAULT_EOA_ADDRESS)).toBeInTheDocument();
  });

  it('renders the wallet icon', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(screen.getByTestId('tb-wallet')).toBeInTheDocument();
  });

  it('renders Copy button', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(screen.getByRole('button', { name: /Copy/i })).toBeInTheDocument();
  });

  it('renders Show QR Code button', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(
      screen.getByRole('button', { name: /Show QR Code/i }),
    ).toBeInTheDocument();
  });

  it('copies address and shows success message when Copy is clicked', async () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
    expect(mockCopyToClipboard).toHaveBeenCalledWith(DEFAULT_EOA_ADDRESS);
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith('Address copied!');
    });
  });

  it('calls onCopied callback when Copy is clicked', async () => {
    const onCopied = jest.fn();
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} onCopied={onCopied} />);
    fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
    expect(onCopied).toHaveBeenCalledTimes(1);
  });

  it('does not call onCopied if not provided', async () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith('Address copied!');
    });
    // No error should be thrown
  });

  it('renders "to" label when provided', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} to="To Pearl Wallet" />);
    expect(screen.getByText('To Pearl Wallet')).toBeInTheDocument();
  });

  it('does not render "to" label when not provided', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(screen.queryByText('To Pearl Wallet')).not.toBeInTheDocument();
  });

  it('opens QR modal when Show QR Code is clicked', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} chainName="Gnosis" />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(screen.getByText('Scan QR Code')).toBeInTheDocument();
  });

  it('shows chain name in the QR modal when chainName is provided', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} chainName="Gnosis" />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(screen.getByText('Pearl - Gnosis Address')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Use this address to send funds from your external wallet on/,
      ),
    ).toBeInTheDocument();
  });

  it('does not show chain-specific text in QR modal when chainName is not provided', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(screen.queryByText(/Pearl -.*Address/)).not.toBeInTheDocument();
  });

  it('copies address from the QR modal Copy Address button', async () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} chainName="Gnosis" />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    const copyButtons = screen.getAllByRole('button', { name: /Copy/i });
    // There's a "Copy" button and a "Copy Address" button in the modal
    const modalCopyButton = copyButtons.find((btn) =>
      btn.textContent?.includes('Copy Address'),
    );
    expect(modalCopyButton).toBeDefined();
    fireEvent.click(modalCopyButton!);
    expect(mockCopyToClipboard).toHaveBeenCalledWith(DEFAULT_EOA_ADDRESS);
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith('Address copied!');
    });
  });

  it('sets the "to" label at the small text size (row 122a)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} to="To Pearl Wallet" />);
    expect(screen.getByText('To Pearl Wallet')).toHaveClass('text-sm');
  });

  it('keeps 12px between the address and the buttons (row 122b)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    const buttonRow = screen.getByRole('button', { name: /Copy/i })
      .parentElement as HTMLElement;
    expect(buttonRow).not.toHaveStyle({ marginTop: '-8px' });
    expect(buttonRow.parentElement).toHaveStyle({ gap: '12px' });
    expect(buttonRow.parentElement).toContainElement(
      screen.getByText(DEFAULT_EOA_ADDRESS),
    );
  });

  it('draws the Copy and Show QR Code icons at 16px (row 122c)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    expect(screen.getByTestId('tb-copy')).toHaveAttribute('data-size', '16');
    expect(screen.getByTestId('tb-qrcode')).toHaveAttribute('data-size', '16');
  });

  it('draws the Scan QR Code modal 400px wide with the theme radius (rows 170a, 170b)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    const modal = document.querySelector('.ant-modal') as HTMLElement;
    expect(modal).toHaveStyle({ width: '400px' });
    const content = document.querySelector('.ant-modal-content') as HTMLElement;
    expect(content.style.borderRadius).toBe('');
  });

  it('keeps 16px under the title without a chain name and 32px with one (row 170c)', () => {
    const { unmount } = render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(document.querySelector('.ant-modal-body > .ant-flex')).toHaveClass(
      'mt-16',
    );
    unmount();

    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} chainName="Gnosis" />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(document.querySelector('.ant-modal-body > .ant-flex')).toHaveClass(
      'mt-32',
    );
  });

  it('frames a 140px QR code in a 188px box with a 2px border (row 171a)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    const qrCode = document.querySelector('.ant-qrcode') as HTMLElement;
    expect(qrCode).toHaveStyle({ width: '140px', height: '140px' });
    expect(qrCode).toHaveClass('ant-qrcode-borderless');
    expect(getComputedStyle(qrCode.parentElement as HTMLElement)).toMatchObject(
      {
        width: '188px',
        height: '188px',
        borderRadius: '24px',
        borderWidth: '2px',
        boxSizing: 'border-box',
      },
    );
  });

  it('keeps 8px between the address heading and the description (row 171c)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} chainName="Gnosis" />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    expect(
      screen.getByText('Pearl - Gnosis Address').parentElement,
    ).toHaveStyle({ gap: '8px' });
  });

  it('draws the Copy Address icon at 20px (row 171d)', () => {
    render(<CopyAddress address={DEFAULT_EOA_ADDRESS} />);
    fireEvent.click(screen.getByRole('button', { name: /Show QR Code/i }));
    const icons = screen.getAllByTestId('tb-copy');
    expect(icons[icons.length - 1]).toHaveAttribute('data-size', '20');
  });
});
