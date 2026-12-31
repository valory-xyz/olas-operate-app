import { useQuery } from '@tanstack/react-query';
import { Button } from 'antd';

import { SuccessOutlined } from '@/components/custom-icons';
import { Modal } from '@/components/ui';
import { CONNECT_HARNESS_LABELS, REACT_QUERY_KEYS } from '@/constants';
import { useElectronApi } from '@/hooks/useElectronApi';
import { logErrorOnce } from '@/utils/logOnce';

type ConnectFirstRunModalProps = {
  open: boolean;
  onOpenProfile: () => void;
};

const OCB_PLATFORMS = ['darwin', 'linux'];
const OPEN_PROFILE =
  'Open the Agent Profile to choose your coding tool and start your first session.';
const OCB_APPROVALS = `${CONNECT_HARNESS_LABELS.ocb_cli} is designed to ask before each transaction that moves funds.`;
const OTHER_TOOLS = 'Claude Code and Codex use their own permission settings.';

/** Names OCB CLI only on an OS it supports; an unknown OS counts as unsupported. */
const useDescription = () => {
  const { getOsInfo } = useElectronApi();
  const { data: os } = useQuery({
    queryKey: REACT_QUERY_KEYS.OS_INFO_KEY,
    queryFn: async () => {
      try {
        return (await getOsInfo?.()) ?? null;
      } catch (error) {
        logErrorOnce(
          'os-info',
          'Connect first run: could not read the OS:',
          error instanceof Error ? error.message : String(error),
        );
        throw error;
      }
    },
    networkMode: 'always', // the bridge answers offline too
    staleTime: Infinity,
  });
  const hasOcb = OCB_PLATFORMS.includes(os?.platform ?? '');
  return [OPEN_PROFILE, ...(hasOcb ? [OCB_APPROVALS] : []), OTHER_TOOLS].join(
    ' ',
  );
};

export const ConnectFirstRunModal = ({
  open,
  onOpenProfile,
}: ConnectFirstRunModalProps) => {
  const description = useDescription();
  return (
    <Modal
      open={open}
      size="medium"
      header={<SuccessOutlined />}
      title="Your agent is ready"
      description={description}
      // Non-dismissable: the CTA is the only way out. `closable` already defaults
      // to false; mask/ESC are inert only because no `onCancel` is passed, so pin
      // them explicitly rather than relying on that.
      maskClosable={false}
      keyboard={false}
      action={
        <Button type="primary" block className="mt-32" onClick={onOpenProfile}>
          Open Agent Profile
        </Button>
      }
    />
  );
};
