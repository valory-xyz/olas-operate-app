import { Flex } from 'antd';
import styled from 'styled-components';

import { Segmented } from '@/components/ui';
import { VisuallyHidden } from '@/components/ui/VisuallyHidden';
import { COLOR } from '@/constants';
import { SidebarTab } from '@/utils/agentStatus';

const TABS: { value: SidebarTab; label: string }[] = [
  { value: 'current', label: 'Current' },
  { value: 'legacy', label: 'Legacy' },
];

/** Smaller and flatter than the shared tabs: a grey track with a white selected tab. */
const TabsSegmented = styled(Segmented<SidebarTab>)`
  && .ant-segmented {
    border: none;
    border-radius: 8px;
    background-color: ${COLOR.GRAY_1};
    box-shadow: none;
  }

  && .ant-segmented-item,
  && .ant-segmented-thumb {
    border-radius: 6px;
  }

  && .ant-segmented-thumb,
  && .ant-segmented-item.ant-segmented-item-selected {
    background-color: ${COLOR.WHITE};
    box-shadow: none;
  }

  && .ant-segmented-item-label {
    justify-content: center;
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
              <VisuallyHidden>Agent is currently running</VisuallyHidden>
            </>
          )}
        </Flex>
      ),
    }))}
  />
);
