import { Card } from 'antd';
import styled from 'styled-components';

import { SHADOW } from '@/constants';

type CardFlexProps = {
  $gap?: number;
  $noBodyPadding?: boolean;
  $noBorder?: boolean;
  $padding?: string;
  $onboarding?: boolean;
  $newStyles?: boolean;
};

// antd's clearfix pseudo-elements would be flex items, adding a gap at each end.
const HIDDEN_BODY_CLEARFIX = `
  && .ant-card-body::before,
  && .ant-card-body::after {
    display: none;
  }
`;

export const CardFlex = styled(Card)<CardFlexProps>`
  ${(props) => !!props.$noBorder && 'border: none;'}

  ${(props) => !!props.$onboarding && 'width: 624px;'}
  
  border-radius: 16px;
  box-shadow: ${SHADOW.CARD_LARGE};

  ${({ $gap }) => !!$gap && HIDDEN_BODY_CLEARFIX}

  .ant-card-body {
    ${(props) => {
      const { $gap, $noBodyPadding } = props;
      const gapStyle = $gap ? `gap: ${$gap}px;` : '';
      const paddingStyle = $noBodyPadding
        ? 'padding: 0;'
        : (props.$padding && `padding: ${props.$padding};`) || '';

      return `
        display: flex; 
        flex-direction: column; 
        ${gapStyle} 
        ${paddingStyle}
      `;
    }}
  }
`;
