import { Tooltip as AntdTooltip, TooltipProps } from 'antd';
import { CSSProperties } from 'styled-components';

import { TOOLTIP_RADIUS } from '@/constants';

// Inline, because antd caps the theme radius on left and right placements.
const overlayInnerStyle: CSSProperties = {
  padding: '8px 12px',
  borderRadius: TOOLTIP_RADIUS.DEFAULT,
};

/** A tooltip whose text fits on one line takes the smaller corner radius and doesn't wrap. */
export const SINGLE_LINE_TOOLTIP_STYLE: CSSProperties = {
  borderRadius: TOOLTIP_RADIUS.SINGLE_LINE,
  whiteSpace: 'nowrap',
};

/** Lifts antd's maximum tooltip width, so a one-line tooltip hugs its text. */
export const SINGLE_LINE_TOOLTIP_ROOT_STYLE: CSSProperties = {
  maxWidth: 'none',
};

type PearlTooltipProps = TooltipProps & { isSingleLine?: boolean };

export const Tooltip = ({
  isSingleLine,
  overlayInnerStyle: overlayInnerStyleProps,
  overlayStyle: overlayStyleProps,
  ...rest
}: PearlTooltipProps) => {
  return (
    <AntdTooltip
      arrow={false}
      overlayStyle={{
        ...(isSingleLine && SINGLE_LINE_TOOLTIP_ROOT_STYLE),
        ...overlayStyleProps,
      }}
      overlayInnerStyle={{
        ...overlayInnerStyle,
        ...(isSingleLine && SINGLE_LINE_TOOLTIP_STYLE),
        ...overlayInnerStyleProps,
      }}
      {...rest}
    />
  );
};
