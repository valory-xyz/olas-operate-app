import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------
import { TokenAmountInput } from '../../../components/ui/TokenAmountInput';
import { TokenSymbolMap } from '../../../config/tokens';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => (
    <img {...props} alt={props.alt as string} />
  ),
}));

jest.mock('react-icons/tb', () => ({
  TbInfoCircle: (props: Record<string, unknown>) => (
    <span data-testid="tb-info-circle" data-size={props.size}>
      info
    </span>
  ),
  TbWallet: (props: Record<string, unknown>) => (
    <span data-testid="tb-wallet" data-size={props.size}>
      wallet
    </span>
  ),
}));

jest.mock('../../../components/ui/tooltips', () => ({
  Tooltip: ({
    children,
    title,
  }: {
    children: React.ReactNode;
    title: React.ReactNode;
  }) => (
    <div data-testid="tooltip">
      <div data-testid="tooltip-title">{title}</div>
      {children}
    </div>
  ),
}));

describe('TokenAmountInput', () => {
  const defaultProps = {
    value: 100,
    totalAmount: 1000,
    onChange: jest.fn(),
    tokenSymbol: TokenSymbolMap.OLAS as keyof typeof TokenSymbolMap,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the token image and symbol', () => {
    render(<TokenAmountInput {...defaultProps} />);
    expect(screen.getByAltText(TokenSymbolMap.OLAS)).toBeInTheDocument();
    expect(screen.getByText(TokenSymbolMap.OLAS)).toBeInTheDocument();
  });

  it('renders the wallet icon with total amount', () => {
    render(<TokenAmountInput {...defaultProps} />);
    expect(screen.getByTestId('tb-wallet')).toBeInTheDocument();
  });

  it('shows the token logo at 24px (row 111d)', () => {
    render(<TokenAmountInput {...defaultProps} />);
    const logo = screen.getByAltText(TokenSymbolMap.OLAS);
    expect(logo).toHaveAttribute('width', '24');
    expect(logo).toHaveAttribute('height', '24');
  });

  it('shows a 16px wallet icon and a 14/20 balance (rows 111e, 111f)', () => {
    render(<TokenAmountInput {...defaultProps} />);
    expect(screen.getByTestId('tb-wallet')).toHaveAttribute('data-size', '16');
    const balance = screen.getByTestId('tb-wallet').nextElementSibling;
    expect(balance).toHaveClass('text-sm');
    expect(balance).not.toHaveClass('leading-normal');
  });

  it('keeps the bottom row inside the container (row 111h)', () => {
    render(<TokenAmountInput {...defaultProps} />);
    // wallet > balance group > bottom row
    const row = screen.getByTestId('tb-wallet').parentElement?.parentElement;
    expect(row).toHaveClass('border-box');
  });

  it('draws the quick selects as plain text links 12px apart (row 111g)', () => {
    render(<TokenAmountInput {...defaultProps} />);
    const button = screen.getByText('10%').closest('button') as HTMLElement;
    expect(button).toHaveClass('btn-text-link');
    expect(button.style.padding).toBe('');
    expect(button.parentElement).toHaveStyle({ gap: '12px' });
  });

  it('renders quick select buttons by default', () => {
    render(<TokenAmountInput {...defaultProps} />);
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('hides quick select buttons when showQuickSelects is false', () => {
    render(<TokenAmountInput {...defaultProps} showQuickSelects={false} />);
    expect(screen.queryByText('10%')).not.toBeInTheDocument();
    expect(screen.queryByText('25%')).not.toBeInTheDocument();
    expect(screen.queryByText('50%')).not.toBeInTheDocument();
    expect(screen.queryByText('100%')).not.toBeInTheDocument();
  });

  it('calls onChange with 10% of totalAmount', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    fireEvent.click(screen.getByText('10%'));
    expect(onChange).toHaveBeenCalledWith(100, { withdrawAll: false });
  });

  it('calls onChange with 25% of totalAmount', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    fireEvent.click(screen.getByText('25%'));
    expect(onChange).toHaveBeenCalledWith(250, { withdrawAll: false });
  });

  it('calls onChange with 50% of totalAmount', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    fireEvent.click(screen.getByText('50%'));
    expect(onChange).toHaveBeenCalledWith(500, { withdrawAll: false });
  });

  it('calls onChange with 100% of totalAmount and withdrawAll=true', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    fireEvent.click(screen.getByText('100%'));
    expect(onChange).toHaveBeenCalledWith(1000, { withdrawAll: true });
  });

  it('does not render tooltip when tooltipInfo is not provided', () => {
    render(<TokenAmountInput {...defaultProps} />);
    expect(screen.queryByTestId('tooltip')).not.toBeInTheDocument();
  });

  it('renders tooltip when tooltipInfo is provided', () => {
    render(
      <TokenAmountInput {...defaultProps} tooltipInfo="Some tooltip info" />,
    );
    expect(screen.getByTestId('tooltip')).toBeInTheDocument();
    expect(screen.getByText('Some tooltip info')).toBeInTheDocument();
  });

  it('calls onChange with null when input value is cleared', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '' } });
    // antd InputNumber fires onChange(null) when cleared
    expect(onChange).toHaveBeenCalledWith(null, { withdrawAll: false });
  });

  it('handles hasError prop', () => {
    const { container } = render(
      <TokenAmountInput {...defaultProps} hasError />,
    );
    // The container div should be in the DOM
    expect(container.firstChild).toBeInTheDocument();
  });

  it('handles hasError=false (default)', () => {
    const { container } = render(
      <TokenAmountInput {...defaultProps} hasError={false} />,
    );
    expect(container.firstChild).toBeInTheDocument();
  });

  it('does not call onChange if decimal places exceed 6', () => {
    const onChange = jest.fn();
    render(<TokenAmountInput {...defaultProps} onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    // Try to enter a number with > 6 decimal places
    fireEvent.change(input, { target: { value: '1.1234567' } });
    // handleChange rejects values with more than 6 decimal places
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders with maxAmount prop', () => {
    render(<TokenAmountInput {...defaultProps} maxAmount={500} />);
    const input = screen.getByRole('spinbutton');
    expect(input).toBeInTheDocument();
  });

  it('renders different token symbols', () => {
    render(
      <TokenAmountInput
        {...defaultProps}
        tokenSymbol={TokenSymbolMap.ETH as keyof typeof TokenSymbolMap}
      />,
    );
    expect(screen.getByText(TokenSymbolMap.ETH)).toBeInTheDocument();
  });

  describe('decimal comma', () => {
    const AMBIGUOUS =
      'This amount can be read in two ways. Type it with a point for decimals, like 1234.56.';

    const Field = ({ initial = 0 }: { initial?: number }) => {
      const [value, setValue] = useState(initial);
      return (
        <>
          <TokenAmountInput
            {...defaultProps}
            value={value}
            onChange={(newValue) => setValue(newValue ?? 0)}
          />
          <output>{value}</output>
        </>
      );
    };
    const getField = () => screen.getByRole<HTMLInputElement>('spinbutton');
    const typeOver = (text: string) => {
      fireEvent.change(getField(), { target: { value: '' } });
      [...text].forEach((key) => {
        const input = getField();
        if (!fireEvent.keyDown(input, { key })) return;
        const end = input.value.length;
        fireEvent.change(input, { target: { value: input.value + key } });
        input.setSelectionRange(end + 1, end + 1);
      });
    };
    const paste = (text: string) =>
      fireEvent.paste(getField(), { clipboardData: { getData: () => text } });

    it.each([
      ['0,05', '0.05'],
      ['1,5', '1.5'],
      ['0.05', '0.05'],
    ])('reads typed %s as %s', (typed, expected) => {
      render(<Field />);
      typeOver(typed);
      expect(screen.getByRole('status')).toHaveTextContent(expected);
    });

    it('ignores a second decimal sign', () => {
      render(<Field />);
      typeOver('1,5,2');
      expect(screen.getByRole('status')).toHaveTextContent('1.52');
    });

    it.each([
      ['0,05', '0.05'],
      ['1.234,56', '1234.56'],
      ['0.123456789', '0.123456'],
    ])('reads pasted %s as %s', (pasted, expected) => {
      render(<Field initial={7} />);
      paste(pasted);
      expect(screen.getByRole('status')).toHaveTextContent(expected);
    });

    it('keeps its value and explains a pasted amount with two readings, until the next edit', () => {
      render(<Field initial={7} />);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      paste('1,234');
      expect(screen.getByRole('alert')).toHaveTextContent(AMBIGUOUS);
      expect(screen.getByRole('status')).toHaveTextContent(/^7$/);

      fireEvent.change(getField(), { target: { value: '8' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      paste('1,234');
      expect(screen.getByRole('alert')).toHaveTextContent(AMBIGUOUS);
      fireEvent.click(screen.getByText('50%'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('ignores pasted text that is not an amount', () => {
      render(<Field initial={7} />);
      paste('hello');
      expect(screen.getByRole('status')).toHaveTextContent(/^7$/);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
