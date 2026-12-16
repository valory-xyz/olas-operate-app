import { Button } from 'antd';
import styled from 'styled-components';

export const CompactIconButton = styled(Button).attrs({ size: 'small' })`
  /* Three classes, to beat antd's icon-only padding reset. */
  &&& {
    padding: 6px;
    border-radius: 8px;
  }

  &&& .anticon {
    font-size: 16px;
  }
`;
