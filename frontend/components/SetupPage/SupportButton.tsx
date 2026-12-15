import { Button } from 'antd';
import { TbHelpSquareRounded } from 'react-icons/tb';
import styled from 'styled-components';

import { Tooltip } from '@/components/ui';
import { SHADOW } from '@/constants';
import { useSupportModal } from '@/context/SupportModalProvider';

const SupportButtonContainer = styled.div`
  position: absolute;
  bottom: 32px;
  right: 32px;
`;

// Global neutral-button hover/press rules replace box-shadow wholesale, so each state restates the floating shadow.
const FloatingButton = styled(Button)`
  &&& {
    box-shadow: ${SHADOW.FLOATING_BUTTON}, var(--bevel-neutral-default);
  }

  &&&:not(:disabled):hover {
    box-shadow: ${SHADOW.FLOATING_BUTTON}, var(--bevel-neutral-hover);
  }

  &&&:not(:disabled):active,
  &&&:not(:disabled):focus-visible {
    box-shadow: ${SHADOW.FLOATING_BUTTON}, var(--bevel-neutral-active);
  }
`;

export const SupportButton = () => {
  const { toggleSupportModal } = useSupportModal();

  const openSupportModal = () => {
    toggleSupportModal();
  };

  return (
    <Tooltip title="Contact support" placement="left" isSingleLine>
      <SupportButtonContainer>
        <FloatingButton
          size="large"
          icon={<TbHelpSquareRounded size={20} />}
          onClick={openSupportModal}
        />
      </SupportButtonContainer>
    </Tooltip>
  );
};
