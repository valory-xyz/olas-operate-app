import { Button as AntdButton, Flex } from 'antd';
import { TbChevronLeft } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR } from '@/constants';

type AgentHeaderV1Props = {
  onPrev?: () => void;
};

// A link, not a ghost button: no inset, no fill or bevel in any state, and not the small button's icon gap.
const Button = styled(AntdButton)`
  &&& {
    gap: 6px;
    padding: 0;
    font-size: 16px;
    color: ${COLOR.TEXT_NEUTRAL_TERTIARY} !important;
    background: none !important;
    box-shadow: none !important;
  }
`;

/**
 * Displays a header for the agent which includes a back button.
 */
export const BackButton = ({ onPrev }: AgentHeaderV1Props) => (
  <Flex>
    {onPrev && (
      <Button onClick={() => onPrev()} type="text" size="small">
        <TbChevronLeft size={20} /> Back
      </Button>
    )}
  </Flex>
);
