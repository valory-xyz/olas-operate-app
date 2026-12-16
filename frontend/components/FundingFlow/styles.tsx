import { Button, Flex, Typography } from 'antd';
import Image from 'next/image';
import { ReactNode } from 'react';
import styled from 'styled-components';

import { COLOR } from '@/constants';

const { Text } = Typography;

/** A full-width section of the flow card, separated from the next by a rule. */
export const CardRow = styled(Flex)`
  padding: 16px 24px;
  border-bottom: 1px solid ${COLOR.GRAY_3};

  &:last-child {
    border-bottom: none;
  }
`;

export const SectionRow = styled(CardRow)`
  && {
    padding: 24px;
  }
`;

type BannerTone = 'info' | 'progress' | 'success' | 'error';

const BANNER_COLORS: Record<
  BannerTone,
  { background: string; text: string; border: string }
> = {
  info: {
    background: COLOR.BG.INFO.DEFAULT,
    text: COLOR.TEXT_INFO,
    border: COLOR.BORDER_COLOR.INFO.DEFAULT,
  },
  progress: {
    background: COLOR.PURPLE_LIGHT_3,
    text: COLOR.PURPLE,
    border: COLOR.PURPLE_LIGHT_4,
  },
  success: {
    background: COLOR.BG.SUCCESS.DEFAULT,
    text: COLOR.TEXT_COLOR.SUCCESS.DEFAULT,
    border: COLOR.BORDER_COLOR.SUCCESS.DEFAULT,
  },
  error: {
    background: COLOR.BG.ERROR.DEFAULT,
    text: COLOR.TEXT_COLOR.ERROR.DEFAULT,
    border: COLOR.BORDER_COLOR.ERROR.DEFAULT,
  },
};

// Outranks CardRow's `:last-child` reset so the tone line stays on the last row.
const BannerRow = styled(CardRow)<{ $tone: BannerTone }>`
  &&& {
    padding: 12px 24px;
    background: ${({ $tone }) => BANNER_COLORS[$tone].background};
    color: ${({ $tone }) => BANNER_COLORS[$tone].text};
    border-top: 1px solid ${({ $tone }) => BANNER_COLORS[$tone].border};
    border-bottom: 1px solid ${({ $tone }) => BANNER_COLORS[$tone].border};
    justify-content: center;
    align-items: center;
    text-align: center;
  }
`;

export const SlowStepNote = styled(Text)`
  && {
    color: ${COLOR.BORDER_COLOR.BRAND.ACTIVE};
  }
`;

export const Banner = ({
  tone,
  icon,
  children,
}: {
  tone: BannerTone;
  icon?: ReactNode;
  children: ReactNode;
}) => (
  <BannerRow $tone={tone} gap={8} vertical>
    <Flex gap={8} align="center">
      {icon}
      {children}
    </Flex>
  </BannerRow>
);

export const TokenIcon = ({
  src,
  alt,
  size = 20,
}: {
  src?: string;
  alt: string;
  size?: number;
}) => (src ? <Image src={src} alt={alt} width={size} height={size} /> : null);

// Outranks the global default-button states, which add a bevel and their own fills.
const OptionChip = styled(Button)`
  &&&& {
    height: 40px;
    padding: 8px 16px 8px 12px;
    gap: 6px;
    border: 1px solid ${COLOR.GRAY_3};
    border-radius: 10px;
    background: ${COLOR.WHITE};
    box-shadow: none;
  }

  /* The icon is an inline img, which would otherwise sit on the label's baseline. */
  &&&& .ant-btn-icon {
    display: flex;
    line-height: 0;
  }

  &&&&:not(:disabled):hover,
  &&&&:not(:disabled):focus-visible,
  &&&&:not(:disabled):active {
    color: ${COLOR.TEXT_NEUTRAL_PRIMARY} !important;
    border: 1px solid ${COLOR.BORDER_COLOR.NEUTRAL.DEFAULT};
    background: ${COLOR.BACKGROUND} !important;
    box-shadow: none;
  }

  &&&&:not(:disabled):active > * {
    transform: none;
  }
`;

/** A tag-like button for a chain or token choice. */
export const OptionButton = ({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon?: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <OptionChip
    size="large"
    onClick={onClick}
    disabled={disabled}
    icon={icon ? <TokenIcon src={icon} alt={label} /> : undefined}
  >
    {label}
  </OptionChip>
);

const SelectionLabel = styled(Text)`
  width: 50px;
`;

/** "Chain: <icon> Base [Change]" */
export const SelectionRow = ({
  label,
  icon,
  value,
  onChange,
}: {
  label: string;
  icon?: string;
  value: string;
  onChange?: () => void;
}) => (
  <CardRow justify="space-between" align="center">
    <Flex gap={12} align="center">
      <SelectionLabel className="text-neutral-tertiary">
        {label}:
      </SelectionLabel>
      <Flex gap={6} align="center">
        <TokenIcon src={icon} alt={value} />
        <Text>{value}</Text>
      </Flex>
    </Flex>
    {onChange && (
      <Button size="small" onClick={onChange}>
        Change
      </Button>
    )}
  </CardRow>
);
