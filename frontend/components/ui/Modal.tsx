import {
  Flex,
  Modal as AntdModal,
  ModalProps as AntdModalProps,
  Typography,
} from 'antd';
import { ReactNode } from 'react';

const { Title, Text } = Typography;

export const MEDIUM_MODAL_PADDING = 32;
export const MODAL_BORDER_RADIUS = 12;

type ModalSize = 'small' | 'medium' | 'large';

const modalStylesMap: Record<
  ModalSize,
  {
    width: number;
    padding: number;
    flexAlign: 'center' | 'flex-start';
    textAlignClass: string;
  }
> = {
  small: {
    width: 400,
    padding: 24,
    flexAlign: 'flex-start',
    textAlignClass: 'text-left',
  },
  medium: {
    width: 460,
    padding: MEDIUM_MODAL_PADDING,
    flexAlign: 'center',
    textAlignClass: 'text-center',
  },
  large: {
    width: 640,
    padding: 32,
    flexAlign: 'flex-start',
    textAlignClass: 'text-left',
  },
} as const;

const MODAL_STYLES: AntdModalProps['styles'] = {
  content: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    borderRadius: `${MODAL_BORDER_RADIUS}px`,
  },
};

type ModalAlign = 'center' | 'flex-start';

type ModalProps = {
  header?: ReactNode;
  title?: string;
  description?: ReactNode;
  size?: ModalSize;
  /** Overrides the size's default alignment, e.g. a left-aligned medium modal. */
  align?: ModalAlign;
  action?: ReactNode;
};

const textAlignClassMap: Record<ModalAlign, string> = {
  center: 'text-center',
  'flex-start': 'text-left',
};

export const Modal = ({
  header = null,
  title,
  description,
  size = 'medium',
  align,
  action = null,
  closable = false,
  ...props
}: ModalProps & AntdModalProps) => {
  const sizeStyles = {
    ...modalStylesMap[size],
    ...(align && {
      flexAlign: align,
      textAlignClass: textAlignClassMap[align],
    }),
  };

  return (
    <AntdModal
      open
      centered
      footer={null}
      width={sizeStyles.width}
      styles={{
        content: {
          ...MODAL_STYLES.content,
          minHeight: size === 'small' ? undefined : '264px',
          padding: `${sizeStyles.padding}px`,
        },
        footer: { marginTop: 24 },
      }}
      closable={closable}
      {...props}
    >
      <Flex vertical align={sizeStyles.flexAlign} style={{ width: '100%' }}>
        {header}
        {title && (
          <Title
            level={5}
            className={`${header ? 'mt-32' : 'mt-0'} mb-12 ${sizeStyles.textAlignClass}`}
          >
            {title}
          </Title>
        )}
        {description && (
          <Text type="secondary" className={sizeStyles.textAlignClass}>
            {description}
          </Text>
        )}
        {action}
      </Flex>
    </AntdModal>
  );
};
