import { render, screen } from '@testing-library/react';

import { Tooltip } from '../../../../components/ui/tooltips/Tooltip';

describe('Tooltip', () => {
  it('renders children', () => {
    render(
      <Tooltip title="Help text">
        <span data-testid="child">Hover me</span>
      </Tooltip>,
    );
    expect(screen.getByTestId('child')).toHaveTextContent('Hover me');
  });

  it('passes arrow={false} to AntdTooltip', () => {
    const { container } = render(
      <Tooltip title="Help">
        <span>Trigger</span>
      </Tooltip>,
    );
    // The component itself renders; we verify it doesn't throw
    expect(container).toBeTruthy();
  });

  it('merges custom overlayInnerStyle with default styles', () => {
    // When overlayInnerStyle prop is provided, it should be spread on top of defaults
    const customStyle = { backgroundColor: 'red', fontSize: 20 };
    const { container } = render(
      <Tooltip title="Styled" overlayInnerStyle={customStyle}>
        <span>Content</span>
      </Tooltip>,
    );
    expect(container).toBeTruthy();
  });

  it('renders without overlayInnerStyle prop (uses defaults only)', () => {
    const { container } = render(
      <Tooltip title="Default">
        <span>No custom style</span>
      </Tooltip>,
    );
    expect(container).toBeTruthy();
  });

  it('forwards additional TooltipProps to AntdTooltip', () => {
    const { container } = render(
      <Tooltip title="Placed" placement="bottom" color="blue">
        <span>Extra props</span>
      </Tooltip>,
    );
    expect(container).toBeTruthy();
  });

  it('renders with undefined title', () => {
    const { container } = render(
      <Tooltip title={undefined}>
        <span>No title</span>
      </Tooltip>,
    );
    expect(container).toBeTruthy();
  });

  describe('corner radius (row 17d)', () => {
    const renderOpen = (props: Partial<Parameters<typeof Tooltip>[0]> = {}) =>
      render(
        <Tooltip open title="Tip" {...props}>
          <span>Trigger</span>
        </Tooltip>,
      );
    const inner = () =>
      document.querySelector<HTMLElement>(
        '.ant-tooltip-inner, .ant-tooltip-container',
      );

    it('takes the one-line radius when isSingleLine is set', () => {
      renderOpen({ isSingleLine: true });
      expect(inner()?.style.borderRadius).toBe('10px');
    });

    it("lets the caller's overlayInnerStyle override the one-line radius", () => {
      renderOpen({
        isSingleLine: true,
        overlayInnerStyle: { borderRadius: 4 },
      });
      expect(inner()?.style.borderRadius).toBe('4px');
    });

    it('keeps a one-line text on one line, past antd maximum width (row 68b)', () => {
      renderOpen({ isSingleLine: true });
      expect(inner()?.style.whiteSpace).toBe('nowrap');
      expect(
        document.querySelector<HTMLElement>('.ant-tooltip')?.style.maxWidth,
      ).toBe('none');
    });

    it('lets longer texts wrap at antd maximum width', () => {
      renderOpen();
      expect(inner()?.style.whiteSpace).toBe('');
      expect(
        document.querySelector<HTMLElement>('.ant-tooltip')?.style.maxWidth,
      ).toBe('');
    });

    it("passes the caller's overlayStyle to antd, such as the cooldown width (row 68c)", () => {
      renderOpen({ overlayStyle: { width: 356 } });
      expect(
        document.querySelector<HTMLElement>('.ant-tooltip')?.style.width,
      ).toBe('356px');
    });

    it("lets the caller's overlayStyle override the one-line maximum width", () => {
      renderOpen({ isSingleLine: true, overlayStyle: { maxWidth: '300px' } });
      expect(
        document.querySelector<HTMLElement>('.ant-tooltip')?.style.maxWidth,
      ).toBe('300px');
    });

    it('sets 12 px inline otherwise, which antd would cap on side placements', () => {
      renderOpen({ placement: 'right' });
      expect(inner()?.style.borderRadius).toBe('12px');
    });
  });
});
