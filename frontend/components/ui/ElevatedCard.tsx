import { Card } from 'antd';
import styled from 'styled-components';

import { SHADOW } from '@/constants';

export const ElevatedCard = styled(Card)`
  && {
    box-shadow: ${SHADOW.CARD_LARGE};
  }
`;
