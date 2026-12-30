import { Flex } from 'antd';
import styled from 'styled-components';

import { Segmented, VisuallyHidden } from '@/components/ui';
import { COLOR } from '@/constants';
import { SidebarTab } from '@/utils/agentStatus';

import { AGENT_RUNNING_TEXT } from './constants';

const TABS: { value: SidebarTab; label: string }[] = [
  { value: 'current', label: 'Current' },
  { value: 'legacy', label: 'Legacy' },
];

const TabsSegmented = styled(Segmented<SidebarTab>)`
  && .ant-segmented {
    padding: 2px;
    border: none;
    border-radius: 8px;
    box-shadow: none;
  }

  && .ant-segmented-item,
  && .ant-segmented-thumb {
    border-radius: 6px;
  }

  && .ant-segmented-item-label {
    min-height: 0;
    padding: 4px 8px;
    font-size: 12px;
    line-height: 16px;
  }

  && .ant-segmented-item-selected .ant-segmented-item-label {
    font-weight: 500;
  }
`;

const RunningDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${COLOR.PURPLE};
`;

type SidebarTabsProps = {
  openTab: SidebarTab;
  isRunningInClosedTab: boolean;
  onChange: (tab: SidebarTab) => void;
};

export const SidebarTabs = ({
  openTab,
  isRunningInClosedTab,
  onChange,
}: SidebarTabsProps) => (
  <TabsSegmented
    flat
    block
    value={openTab}
    onChange={onChange}
    options={TABS.map(({ value, label }) => ({
      value,
      label: (
        <Flex align="center" gap={4}>
          {label}
          {isRunningInClosedTab && value !== openTab && (
            <>
              <RunningDot aria-hidden="true" />
              <VisuallyHidden>{AGENT_RUNNING_TEXT}</VisuallyHidden>
            </>
          )}
        </Flex>
      ),
    }))}
  />
);
