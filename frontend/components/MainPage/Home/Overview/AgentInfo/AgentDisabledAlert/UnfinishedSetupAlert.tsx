import { Button, Typography } from 'antd';

import { Alert } from '@/components/ui';
import { SetupState } from '@/hooks/useCompleteAgentSetup';

const { Text } = Typography;

type UnfinishedSetupAlertProps = {
  setupState: SetupState;
  handleCompleteSetup: () => void;
};

export const UnfinishedSetupAlert = ({
  setupState,
  handleCompleteSetup,
}: UnfinishedSetupAlertProps) => {
  return (
    <Alert
      wide
      showIcon
      className="mt-16"
      type="error"
      message={
        <>
          <Text className="text-sm font-weight-500">Complete Agent Setup</Text>
          <Text className="text-sm flex mt-4 mb-8">
            Setup is nearly done. Fund the agent so it has what it needs to
            start working.
          </Text>
          <Button
            size="small"
            onClick={handleCompleteSetup}
            loading={setupState === 'detecting'}
          >
            Complete Setup
          </Button>
        </>
      }
    />
  );
};
