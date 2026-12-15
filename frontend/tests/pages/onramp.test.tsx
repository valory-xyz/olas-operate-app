import { render, screen } from '@testing-library/react';
import { useRouter } from 'next/router';

jest.mock('next/router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('../../components/OnRampIframe/OnRampIframe', () => ({
  OnRampIframe: ({
    usdAmountToPay,
    networkName,
    cryptoCurrencyCode,
    walletAddress,
  }: {
    usdAmountToPay: number;
    networkName?: string;
    cryptoCurrencyCode?: string;
    walletAddress?: string;
  }) => (
    <div data-testid="onramp-iframe">
      <span data-testid="amount">{usdAmountToPay}</span>
      <span data-testid="network">{networkName}</span>
      <span data-testid="crypto">{cryptoCurrencyCode}</span>
      <span data-testid="wallet">{walletAddress}</span>
    </div>
  ),
}));

jest.mock('../../utils/logOnce', () => ({ logOnce: jest.fn() }));

const mockUseRouter = useRouter as jest.MockedFunction<typeof useRouter>;

const WALLET = '0x1111111111111111111111111111111111111111';

// Must import after mocks are set up
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { default: OnRamp } = require('../../pages/onramp');

describe('OnRamp page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns null when query params are missing (empty query)', () => {
    mockUseRouter.mockReturnValue({ query: {} } as ReturnType<
      typeof useRouter
    >);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when amount is missing', () => {
    mockUseRouter.mockReturnValue({
      query: { networkName: 'ethereum', cryptoCurrencyCode: 'USDC' },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when networkName is missing', () => {
    mockUseRouter.mockReturnValue({
      query: { amount: '100', cryptoCurrencyCode: 'USDC' },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when cryptoCurrencyCode is missing', () => {
    mockUseRouter.mockReturnValue({
      query: { amount: '100', networkName: 'ethereum' },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when amount is 0 (falsy)', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '0',
        networkName: 'ethereum',
        cryptoCurrencyCode: 'USDC',
      },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when networkName is an array', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '100',
        networkName: ['ethereum', 'polygon'],
        cryptoCurrencyCode: 'USDC',
      },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when cryptoCurrencyCode is an array', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '100',
        networkName: 'ethereum',
        cryptoCurrencyCode: ['USDC', 'ETH'],
      },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when walletAddress is missing', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '50.5',
        networkName: 'ethereum',
        cryptoCurrencyCode: 'USDC',
      },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
  });

  it.each([
    ['an array', [WALLET, WALLET]],
    ['an empty string', ''],
    ['not an address', '0xnot-an-address'],
  ])('returns null when walletAddress is %s', (_case, walletAddress) => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '50.5',
        networkName: 'ethereum',
        cryptoCurrencyCode: 'USDC',
        walletAddress,
      },
    } as unknown as ReturnType<typeof useRouter>);

    const { container } = render(<OnRamp />);
    expect(container.innerHTML).toBe('');
    expect(
      jest.requireMock('../../utils/logOnce').logOnce,
    ).toHaveBeenCalledWith(
      '[onramp] No valid walletAddress in the on-ramp URL',
    );
  });

  it('passes a checksummed address when the query has one without 0x', () => {
    const checksummed = '0x5B38Da6a701c568545dCfcB03FcB875f56beddC4';
    mockUseRouter.mockReturnValue({
      query: {
        amount: '50.5',
        networkName: 'ethereum',
        cryptoCurrencyCode: 'USDC',
        walletAddress: checksummed.slice(2).toLowerCase(),
      },
    } as unknown as ReturnType<typeof useRouter>);

    render(<OnRamp />);
    expect(screen.getByTestId('wallet')).toHaveTextContent(checksummed);
  });

  it('renders OnRampIframe with correct props when all params present', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '50.5',
        networkName: 'ethereum',
        cryptoCurrencyCode: 'USDC',
        walletAddress: WALLET,
      },
    } as unknown as ReturnType<typeof useRouter>);

    render(<OnRamp />);
    expect(screen.getByTestId('onramp-iframe')).toBeInTheDocument();
    expect(screen.getByTestId('wallet')).toHaveTextContent(WALLET);
    expect(screen.getByTestId('amount')).toHaveTextContent('50.5');
    expect(screen.getByTestId('network')).toHaveTextContent('ethereum');
    expect(screen.getByTestId('crypto')).toHaveTextContent('USDC');
  });

  it('converts amount string to number correctly', () => {
    mockUseRouter.mockReturnValue({
      query: {
        amount: '123.45',
        networkName: 'gnosis',
        cryptoCurrencyCode: 'XDAI',
        walletAddress: WALLET,
      },
    } as unknown as ReturnType<typeof useRouter>);

    render(<OnRamp />);
    expect(screen.getByTestId('amount')).toHaveTextContent('123.45');
  });
});
