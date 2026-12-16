import { Skeleton } from 'antd';
import styled from 'styled-components';

// antd floors a small input skeleton at 120px; tripled class outranks that rule.
export const SmallInputSkeleton = styled(Skeleton.Input).attrs({
  active: true,
  size: 'small',
})`
  &&& .ant-skeleton-input {
    width: 80px;
    min-width: 80px;
  }
`;
