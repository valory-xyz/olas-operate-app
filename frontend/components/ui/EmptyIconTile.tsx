import { Flex } from 'antd';
import styled from 'styled-components';

import { COLOR } from '@/constants';

/** Neutral (grey) empty-state tile; the lilac brand version is `/empty-icon-background.svg`. */
export const EmptyIconTile = styled(Flex).attrs({
  justify: 'center',
  align: 'center',
})`
  box-sizing: border-box;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  border: 1px solid ${COLOR.GRAY_3};
  background-image: url('/empty-icon-background-neutral.svg');
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
`;
