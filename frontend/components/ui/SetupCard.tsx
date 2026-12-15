import styled from 'styled-components';

import { COLOR, SHADOW } from '@/constants';

export const SetupCard = styled.div<{ $maxWidth?: number }>`
  max-width: ${({ $maxWidth }) => ($maxWidth ? `${$maxWidth}px` : '516px')};
  width: 100%;
  margin: auto;
  border-radius: 16px;
  background: ${COLOR.WHITE};
  box-shadow: ${SHADOW.CARD_LARGE};
`;
