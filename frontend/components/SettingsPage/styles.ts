import styled from 'styled-components';

import { IconContainer } from '@/components/ui';

/** Section icon tile: the border sits inside the tile, which lines up with the section title. */
export const SettingsIconContainer = styled(IconContainer).attrs({
  $isBorderInside: true,
})`
  && {
    align-self: flex-start;
  }
`;
