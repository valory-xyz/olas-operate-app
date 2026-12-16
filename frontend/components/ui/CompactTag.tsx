import { Tag } from 'antd';
import styled from 'styled-components';

/** Tag with the tighter padding used by status and category pills. */
export const CompactTag = styled(Tag)`
  && {
    padding: 1px 5px;
  }
`;
