import { styled } from 'styled-components';

import { CardFlex, IconContainer } from '@/components/ui';
import { COLOR } from '@/constants/colors';

export const RecoveryMethodCard = styled(CardFlex)<{ width?: number }>`
  width: ${({ width }) => (width ? `${width}px` : '416px')};
  border-color: ${COLOR.WHITE};
  && .ant-card-body {
    height: 100%;
    padding: 40px 24px 24px;
  }
  .recovery-method-card-body {
    flex: 1;
  }
`;

/** The border sits inside the tile. */
export const RecoveryMethodIcon = styled(IconContainer).attrs({
  $size: 48,
  $isBorderInside: true,
})`
  && {
    border-radius: 12px;
  }
`;
