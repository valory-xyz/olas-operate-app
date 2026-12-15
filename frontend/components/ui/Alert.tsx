import {
  CheckCircleOutlined,
  InfoCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Alert as AlertAntd, AlertProps as AntdAlertProps } from 'antd';
import { ReactNode } from 'react';

type AlertType = 'primary' | 'info' | 'warning' | 'error' | 'success';

const icons = {
  primary: <InfoCircleOutlined />,
  info: <InfoCircleOutlined />,
  warning: <WarningOutlined />,
  error: <WarningOutlined />,
  success: <CheckCircleOutlined />,
};

type AlertProps = {
  type: AlertType;
  fullWidth?: boolean;
  centered?: boolean;
  /** Alerts with a title line, or a stacked button, keep the roomier 12px padding. */
  wide?: boolean;
  className?: string;
  customIcon?: ReactNode;
} & Omit<AntdAlertProps, 'type'>;

function getAlertClassName(
  type: string,
  fullWidth?: boolean,
  centered?: boolean,
  wide?: boolean,
  className?: string,
) {
  return [
    'custom-alert',
    `custom-alert--${type}`,
    wide && 'custom-alert--wide',
    fullWidth && 'custom-alert--full-width',
    centered && 'custom-alert--centered',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export const Alert = ({
  type,
  fullWidth,
  centered,
  wide,
  className,
  customIcon,
  ...rest
}: AlertProps) => (
  <AlertAntd
    type={type === 'primary' ? undefined : type}
    className={getAlertClassName(type, fullWidth, centered, wide, className)}
    icon={rest.showIcon ? customIcon || icons[type] : undefined}
    {...rest}
  />
);
