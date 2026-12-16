import { Flex, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { RiRobot3Line } from 'react-icons/ri';
import { TbId } from 'react-icons/tb';
import styled from 'styled-components';

import { ContentTransition, Segmented } from '@/components/ui';
import { COLOR } from '@/constants';
import { useConnectSession, useOnboardingSurvey, useService } from '@/hooks';
import { useServices } from '@/hooks/useServices';

import { ConnectFirstRunModal } from './ConnectFirstRunModal';
import { Overview } from './Overview/Overview';
import { Profile } from './Profile/Profile';
import { UnlockChatUiAlert } from './Profile/UnlockChatUiAlert';

type View = 'overview' | 'profile';

type SwitcherProps = {
  value: View;
  onChange: (value: View) => void;
};

/** Unlike the shared tabs, Home draws a grey track with a flat white selected tab. */
const SwitcherSegmented = styled(Segmented<View>)`
  && .ant-segmented {
    background-color: ${COLOR.GRAY_1};
  }

  && .ant-segmented .ant-segmented-thumb,
  && .ant-segmented-item.ant-segmented-item-selected {
    background-color: ${COLOR.WHITE};
    box-shadow: none;
  }

  && .ant-segmented-item {
    width: 130px;
  }

  && .ant-segmented-item-label {
    justify-content: center;
  }
`;

const Switcher = ({ value, onChange }: SwitcherProps) => {
  return (
    <SwitcherSegmented
      value={value}
      onChange={onChange}
      size="large"
      className="mx-auto"
      activeIconColored
      options={[
        {
          value: 'overview',
          icon: <TbId fontSize={20} />,
          label: 'Overview',
        },
        {
          value: 'profile',
          icon: <RiRobot3Line fontSize={20} />,
          label: 'Profile',
        },
      ]}
    />
  );
};

export const Home = () => {
  const {
    selectedAgentType,
    selectedServiceConfigId,
    selectedService,
    selectedAgentConfig,
  } = useServices();
  const { isServiceActive } = useService(selectedService?.service_config_id);
  const { showFirstRunModal, markFirstRunComplete } = useConnectSession();
  const { reportConnectProfileVisit } = useOnboardingSurvey();

  const [view, setView] = useState<View>('overview');
  const [hasVisitedProfile, setHasVisitedProfile] = useState(false);
  const [isUnlockChatUiModalOpen, setIsUnlockChatUiModalOpen] = useState(false);

  const { isX402Enabled } = selectedAgentConfig;

  // Reset view to overview when switching between instances
  useEffect(() => setView('overview'), [selectedServiceConfigId]);

  useEffect(() => {
    // Track when user visits profile
    if (view === 'profile') {
      setHasVisitedProfile(true);
      // Arms the post-setup questionnaire for Connect (see reportConnectProfileVisit).
      reportConnectProfileVisit();
    }
    // Reset if profile was visited after agent run
    if (!isServiceActive) {
      setHasVisitedProfile(false);
    }
  }, [view, isServiceActive, reportConnectProfileVisit]);

  const handleChangeView = useCallback(
    (nextView: View) => {
      // Always allow switching back to overview
      if (nextView === 'overview') {
        setView('overview');
        return;
      }

      // Ensure agent is running before opening profile
      if (!isServiceActive) {
        message.open({
          type: 'error',
          content:
            'Please run the agent first, before attempting to view the agent UI',
          style: { margin: '0 auto' },
        });
        return;
      }

      const doesChatUiRequireApiKey =
        selectedAgentConfig.doesChatUiRequireApiKey;

      if (doesChatUiRequireApiKey && !isX402Enabled) {
        const geminiApiKey =
          selectedService?.env_variables?.GENAI_API_KEY?.value;
        // Chat UI requires Gemini key → show modal if missing
        if (!geminiApiKey) {
          setIsUnlockChatUiModalOpen(true);
          return;
        }
      }

      setView('profile');
    },
    [
      isServiceActive,
      isX402Enabled,
      selectedAgentConfig.doesChatUiRequireApiKey,
      selectedService?.env_variables?.GENAI_API_KEY?.value,
    ],
  );

  return (
    <ContentTransition
      animationKey={selectedServiceConfigId ?? selectedAgentType}
      className="flex flex-col flex-auto"
    >
      <Flex vertical gap={40} className="flex-auto">
        <Switcher value={view} onChange={handleChangeView} />
        {view === 'overview' && (
          <Overview
            openProfile={() => handleChangeView('profile')}
            hasVisitedProfile={hasVisitedProfile}
          />
        )}
        {view === 'profile' && <Profile />}
        <UnlockChatUiAlert
          isOpen={isUnlockChatUiModalOpen}
          onClose={() => setIsUnlockChatUiModalOpen(false)}
          onSkip={() => setView('profile')}
        />
        <ConnectFirstRunModal
          open={showFirstRunModal}
          onOpenProfile={() => {
            markFirstRunComplete();
            handleChangeView('profile');
          }}
        />
      </Flex>
    </ContentTransition>
  );
};
