import { Button } from 'antd';

import { Modal } from '@/components/ui';

type DecommissioningUnavailableModalProps = {
  open: boolean;
  onClose: () => void;
  countdownDisplay: string;
};

export const DecommissioningUnavailableModal = ({
  open,
  onClose,
  countdownDisplay,
}: DecommissioningUnavailableModalProps) => (
  <Modal
    open={open}
    onCancel={onClose}
    closable
    size="small"
    title="Decommissioning Unavailable"
    description={
      // The shared modal draws descriptions secondary; this one is primary text.
      <span className="text-neutral-primary">
        {`Your agent hasn't reached the minimum duration of staking. You'll be able to decommission in: ${countdownDisplay}`}
      </span>
    }
    action={
      <Button onClick={onClose} type="primary" block className="mt-32">
        Close
      </Button>
    }
  />
);
