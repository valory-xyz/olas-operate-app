import Tooltip, { TooltipProps } from 'antd/es/tooltip';
import { CSSProperties, ReactNode } from 'react';
import { LuInfo } from 'react-icons/lu';

import { COLOR } from '@/constants/colors';

import {
  SINGLE_LINE_TOOLTIP_ROOT_STYLE,
  SINGLE_LINE_TOOLTIP_STYLE,
} from './Tooltip';

const DEFAULT_ICON_STYLES = { cursor: 'pointer' };

const BODY_STYLE_BY_SIZE: Record<'small' | 'medium', CSSProperties> = {
  small: { width: 250, padding: '8px 12px' },
  medium: { width: 356, padding: 16 },
};

export const InfoTooltip = ({
  placement = 'topLeft',
  children,
  size = 'small',
  isSingleLine,
  iconSize = 16,
  iconColor = COLOR.TEXT_NEUTRAL_TERTIARY,
  overlayInnerStyle,
  overlayStyle,
  ...rest
}: {
  children: ReactNode;
  iconSize?: number;
  iconColor?: string;
  size?: 'small' | 'medium';
  /** The box hugs a one-line text instead of taking the fixed width. */
  isSingleLine?: boolean;
  placement?: TooltipProps['placement'];
} & TooltipProps) => (
  <Tooltip
    arrow={false}
    title={children}
    placement={placement}
    overlayStyle={{
      ...(isSingleLine && SINGLE_LINE_TOOLTIP_ROOT_STYLE),
      ...overlayStyle,
    }}
    overlayInnerStyle={{
      ...BODY_STYLE_BY_SIZE[size],
      ...(isSingleLine && { ...SINGLE_LINE_TOOLTIP_STYLE, width: 'auto' }),
      ...overlayInnerStyle,
    }}
    {...rest}
  >
    <LuInfo size={iconSize} color={iconColor} style={DEFAULT_ICON_STYLES} />
  </Tooltip>
);
