import { Card } from 'antd';
import styled from 'styled-components';

import { IconContainer } from '@/components/ui';
import { SHADOW } from '@/constants';

export const SettingsCard = styled(Card)`
  && {
    box-shadow: ${SHADOW.CARD_LARGE};
  }
`;

/** Section icon tile: the border sits inside the tile, which lines up with the section title. */
export const SettingsIconContainer = styled(IconContainer).attrs({
  $isBorderInside: true,
})`
  && {
    align-self: flex-start;
  }
`;
