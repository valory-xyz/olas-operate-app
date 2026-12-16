import { render, screen } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------
import { InfoTooltip } from '../../../../components/ui/tooltips/InfoTooltip';
import { COLOR } from '../../../../constants/colors';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

// Mock antd's Tooltip, which the Pearl Tooltip renders, to read the styles it gets
jest.mock('antd', () => {
  const Tooltip = ({
    children,
    title,
    placement,
    overlayInnerStyle,
    overlayStyle,
    ...rest
  }: {
    children: React.ReactNode;
    title: React.ReactNode;
    placement?: string;
    overlayInnerStyle?: React.CSSProperties;
    overlayStyle?: React.CSSProperties;
    arrow?: boolean;
    [key: string]: unknown;
  }) => (
    <div
      data-testid="tooltip"
      data-placement={placement}
      data-overlay-style={JSON.stringify(overlayInnerStyle)}
      data-root-style={JSON.stringify(overlayStyle)}
      data-arrow={String(rest.arrow)}
    >
      <div data-testid="tooltip-title">{title}</div>
      {children}
    </div>
  );
  return { ...jest.requireActual('antd'), Tooltip };
});

jest.mock('react-icons/lu', () => ({
  LuInfo: (props: Record<string, unknown>) => (
    <span
      data-testid="lu-info"
      data-size={props.size}
      data-color={props.color}
      style={props.style as React.CSSProperties}
    >
      info-icon
    </span>
  ),
}));

describe('InfoTooltip', () => {
  it('renders the info icon with default props', () => {
    render(<InfoTooltip>Tooltip content</InfoTooltip>);
    const icon = screen.getByTestId('lu-info');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute('data-size', '16');
    expect(icon).toHaveAttribute('data-color', COLOR.TEXT_NEUTRAL_TERTIARY);
  });

  it('passes children as tooltip title', () => {
    render(<InfoTooltip>My tooltip text</InfoTooltip>);
    expect(screen.getByTestId('tooltip-title')).toHaveTextContent(
      'My tooltip text',
    );
  });

  it('renders with custom iconSize', () => {
    render(<InfoTooltip iconSize={24}>Content</InfoTooltip>);
    const icon = screen.getByTestId('lu-info');
    expect(icon).toHaveAttribute('data-size', '24');
  });

  it('renders with custom iconColor', () => {
    render(<InfoTooltip iconColor={COLOR.BLACK}>Content</InfoTooltip>);
    const icon = screen.getByTestId('lu-info');
    expect(icon).toHaveAttribute('data-color', COLOR.BLACK);
  });

  it('uses topLeft placement by default', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    expect(tooltip).toHaveAttribute('data-placement', 'topLeft');
  });

  it('uses custom placement when provided', () => {
    render(<InfoTooltip placement="bottom">Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    expect(tooltip).toHaveAttribute('data-placement', 'bottom');
  });

  it('applies small size width (250px) by default', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    const overlayStyle = JSON.parse(
      tooltip.getAttribute('data-overlay-style')!,
    );
    expect(overlayStyle.width).toBe(250);
  });

  it('applies medium size width (356px) when size is medium (row 68e)', () => {
    render(<InfoTooltip size="medium">Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    const overlayStyle = JSON.parse(
      tooltip.getAttribute('data-overlay-style')!,
    );
    expect(overlayStyle.width).toBe(356);
  });

  it('pads the small body 8 px 12 px (row 68d)', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const overlayStyle = JSON.parse(
      screen.getByTestId('tooltip').getAttribute('data-overlay-style')!,
    );
    expect(overlayStyle.padding).toBe('8px 12px');
  });

  it('pads the medium body 16 px (row 68d)', () => {
    render(<InfoTooltip size="medium">Content</InfoTooltip>);
    const overlayStyle = JSON.parse(
      screen.getByTestId('tooltip').getAttribute('data-overlay-style')!,
    );
    expect(overlayStyle.padding).toBe(16);
  });

  it('lets a one-line tooltip hug its text without wrapping (row 68b)', () => {
    render(<InfoTooltip isSingleLine>Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    const overlayStyle = JSON.parse(
      tooltip.getAttribute('data-overlay-style')!,
    );
    const rootStyle = JSON.parse(tooltip.getAttribute('data-root-style')!);
    expect(overlayStyle.width).toBe('auto');
    expect(overlayStyle.whiteSpace).toBe('nowrap');
    expect(rootStyle.maxWidth).toBe('none');
  });

  it('keeps the fixed width and antd maximum for longer texts', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    const overlayStyle = JSON.parse(
      tooltip.getAttribute('data-overlay-style')!,
    );
    const rootStyle = JSON.parse(tooltip.getAttribute('data-root-style')!);
    expect(overlayStyle.whiteSpace).toBeUndefined();
    expect(rootStyle.maxWidth).toBeUndefined();
  });

  it("takes the Pearl Tooltip's corner radii (rows 17d, 68b)", () => {
    const { rerender } = render(<InfoTooltip>Content</InfoTooltip>);
    const radius = () =>
      JSON.parse(
        screen.getByTestId('tooltip').getAttribute('data-overlay-style')!,
      ).borderRadius;
    expect(radius()).toBe(12);

    rerender(<InfoTooltip isSingleLine>Content</InfoTooltip>);
    expect(radius()).toBe(10);
  });

  it('merges overlayInnerStyle with width', () => {
    render(
      <InfoTooltip overlayInnerStyle={{ color: 'red' }}>Content</InfoTooltip>,
    );
    const tooltip = screen.getByTestId('tooltip');
    const overlayStyle = JSON.parse(
      tooltip.getAttribute('data-overlay-style')!,
    );
    expect(overlayStyle.width).toBe(250);
    expect(overlayStyle.color).toBe('red');
  });

  it('disables arrow on the tooltip', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const tooltip = screen.getByTestId('tooltip');
    expect(tooltip).toHaveAttribute('data-arrow', 'false');
  });

  it('applies cursor pointer style to the icon', () => {
    render(<InfoTooltip>Content</InfoTooltip>);
    const icon = screen.getByTestId('lu-info');
    expect(icon).toHaveStyle({ cursor: 'pointer' });
  });
});
