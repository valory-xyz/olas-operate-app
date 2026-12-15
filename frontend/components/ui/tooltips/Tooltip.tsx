import { Tooltip as AntdTooltip, TooltipProps } from 'antd';
import { CSSProperties } from 'styled-components';

const overlayInnerStyle: CSSProperties = {
  padding: '8px 12px',
};

/** A tooltip whose text fits on one line takes the smaller corner radius. */
export const SINGLE_LINE_TOOLTIP_STYLE: CSSProperties = { borderRadius: 10 };

type PearlTooltipProps = TooltipProps & { isSingleLine?: boolean };

export const Tooltip = ({ isSingleLine, ...props }: PearlTooltipProps) => {
  const { overlayInnerStyle: overlayInnerStyleProps, ...rest } = props;

  return (
    <AntdTooltip
      arrow={false}
      overlayInnerStyle={{
        ...overlayInnerStyle,
        ...(isSingleLine && SINGLE_LINE_TOOLTIP_STYLE),
        ...overlayInnerStyleProps,
      }}
      {...rest}
    />
  );
};
