import { TooltipProps } from 'antd';
import { CSSProperties, ReactNode } from 'react';
import { LuInfo } from 'react-icons/lu';

import { COLOR } from '@/constants/colors';

import { Tooltip } from './Tooltip';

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
    title={children}
    placement={placement}
    isSingleLine={isSingleLine}
    overlayInnerStyle={{
      ...BODY_STYLE_BY_SIZE[size],
      ...(isSingleLine && { width: 'auto' }),
      ...overlayInnerStyle,
    }}
    {...rest}
  >
    <LuInfo size={iconSize} color={iconColor} style={DEFAULT_ICON_STYLES} />
  </Tooltip>
);
