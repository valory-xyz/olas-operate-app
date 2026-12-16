import { Button, Dropdown } from 'antd';
import { useState } from 'react';
import { TbDots } from 'react-icons/tb';

import { useStakingContractCountdown } from '@/hooks';
import {
  ServiceStakingDetails,
  StakingContractDetails,
} from '@/types/Autonolas';
import { Maybe } from '@/types/Util';

import { DecommissioningUnavailableModal } from '../Decommission/DecommissioningUnavailableModal';

type AgentWalletOverflowMenuProps = {
  onDecommission: () => void;
  isServiceStakedForMinimumDuration: boolean;
  selectedStakingContractDetails: Maybe<
    Partial<StakingContractDetails & ServiceStakingDetails>
  >;
};

export const AgentWalletOverflowMenu = ({
  onDecommission,
  isServiceStakedForMinimumDuration,
  selectedStakingContractDetails,
}: AgentWalletOverflowMenuProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { countdownDisplay } = useStakingContractCountdown(
    selectedStakingContractDetails,
  );

  const handleDecommissionClick = () => {
    if (!isServiceStakedForMinimumDuration) {
      setIsModalOpen(true);
      return;
    }
    onDecommission();
  };

  return (
    <>
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            {
              key: 'decommission',
              label: 'Decommission Agent',
              onClick: handleDecommissionClick,
            },
          ],
        }}
      >
        <Button aria-label="More actions" icon={<TbDots size={20} />} />
      </Dropdown>

      <DecommissioningUnavailableModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        countdownDisplay={countdownDisplay}
      />
    </>
  );
};
