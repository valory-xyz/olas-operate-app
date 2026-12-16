import { Card } from 'antd';
import styled from 'styled-components';

import { SHADOW } from '@/constants';

/** Page card raised off the background by a large shadow. */
export const ElevatedCard = styled(Card)`
  && {
    box-shadow: ${SHADOW.CARD_LARGE};
  }
`;
