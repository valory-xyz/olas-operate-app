import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';

import { Sidebar } from '../../../../components/MainPage/Sidebar/Sidebar';
import { PAGES } from '../../../../constants';
import { SupportedMiddlewareChain } from '../../../../constants/chains';
import { MiddlewareServiceResponse } from '../../../../types/Service';
import {
  makeMiddlewareService,
  SERVICE_PUBLIC_ID_MAP,
} from '../../../helpers/factories';
import { stubResizeObserver } from '../../../helpers/resizeObserver';
import { styledRulesOf } from '../../../helpers/styledRules';

// The real agent list, so that expanded groups and the archive menu are covered.

beforeAll(stubResizeObserver);

jest.mock(
  'ethers-multicall',
  () =>
    jest.requireActual('../../../mocks/ethersMulticall').ethersMulticallMock,
);
jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../config/providers', () => ({}));

const mockGotoPage = jest.fn();
const mockSelect = jest.fn();
const mockUseServices = jest.fn();
let mockRunningServiceConfigId: string | null = null;
let mockArchivedInstances: string[] = [];
let mockIsWalletLoading = false;

jest.mock('../../../../hooks', () => ({
  useServices: () => mockUseServices(),
  useAgentRunning: () => ({
    runningServiceConfigId: mockRunningServiceConfigId,
  }),
  useMasterWalletContext: () => ({ isLoading: mockIsWalletLoading }),
  usePageState: () => ({ pageState: PAGES.Main, goto: mockGotoPage }),
  useSetup: () => ({ goto: jest.fn() }),
  useBalanceAndRefillRequirementsContext: () => ({
    isPearlWalletRefillRequired: false,
  }),
  useAllInstancesRewardStatus: () => new Map(),
}));
jest.mock('../../../../components/MainPage/hooks/useSidebarAgents', () => ({
  useSidebarAgents: () => ({
    pendingArchiveInstanceId: undefined,
    setPendingArchiveInstanceId: jest.fn(),
    pendingArchiveInstanceName: null,
    handleArchiveConfirm: jest.fn(),
    archivedInstances: mockArchivedInstances,
  }),
}));
jest.mock(
  '../../../../components/MainPage/Sidebar/hooks/useAutoOpenUpdateModal',
  () => ({
    useAutoOpenUpdateModal: () => ({
      isOpen: false,
      open: jest.fn(),
      close: jest.fn(),
    }),
  }),
);
jest.mock('../../../../components/MainPage/BackupSeedPhraseAlert', () => ({
  BackupSeedPhraseAlert: () => null,
}));
jest.mock('../../../../components/MainPage/Sidebar/BackupWalletAlert', () => ({
  BackupWalletAlert: () => null,
}));
jest.mock('../../../../components/OnboardingSurvey/FeedbackAlert', () => ({
  FeedbackAlert: () => null,
}));
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableAlert',
  () => ({ UpdateAvailableAlert: () => null }),
);
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableModal',
  () => ({ UpdateAvailableModal: () => null }),
);
jest.mock('../../../../components/MainPage/Sidebar/ArchiveAgentModal', () => ({
  ArchiveAgentModal: () => null,
}));
jest.mock('../../../../components/MainPage/Sidebar/AutoRunControl', () => ({
  AutoRunControl: () => <div>auto-run</div>,
}));

const service = (
  service_config_id: string,
  service_public_id: string,
  chain: SupportedMiddlewareChain,
) =>
  makeMiddlewareService(chain, {
    service_config_id,
    service_public_id,
    name: service_config_id,
    chain_configs: {},
  });

const connect = service('sc-connect', SERVICE_PUBLIC_ID_MAP.CONNECT, 'gnosis');
const omenstrat = service('sc-trader', SERVICE_PUBLIC_ID_MAP.TRADER, 'gnosis');
const polystrat = service(
  'sc-polystrat',
  'valory/polymarket_trader:0.1.0',
  'polygon',
);
const optimus = service(
  'sc-optimus',
  SERVICE_PUBLIC_ID_MAP.OPTIMUS,
  'optimism',
);
const basius = service('sc-basius', 'valory/basius:0.1.0', 'base');
const agentsFun = service('sc-fun', SERVICE_PUBLIC_ID_MAP.MEMOOORR, 'base');
const modius = service('sc-modius', SERVICE_PUBLIC_ID_MAP.OPTIMUS, 'mode');
const pettBro = service('sc-pett', SERVICE_PUBLIC_ID_MAP.PETT_AI, 'base');

const AGENT_NAMES = [
  'Connect',
  'Omenstrat',
  'Polystrat',
  'Optimus',
  'Basius',
  'Agents.fun',
  'Modius',
  'PettBro by Pett.ai',
];

const listedAgents = () =>
  screen
    .queryAllByText((text) => AGENT_NAMES.includes(text))
    .map((element) => element.textContent);

const tab = (name: 'Current' | 'Legacy') =>
  screen.getByRole('radio', { name: new RegExp(`^${name}`) });
const clickTab = (name: 'Current' | 'Legacy') => fireEvent.click(tab(name));
const hasTabs = () => screen.queryAllByRole('radio').length > 0;
const tabTrack = () => tab('Current').closest('.ant-segmented')!;
const header = () =>
  screen.getByText('My agents').parentElement!.parentElement!;
const instanceRows = () => screen.queryAllByText(/^My (?!agents)/);

/** Pearl changing the selection itself, e.g. after archiving. */
let pearlSelects: (serviceConfigId: string) => void;

const setup = (
  services: MiddlewareServiceResponse[] | undefined,
  initiallySelected: string | null,
  { isLoading = false } = {},
) => {
  let agents = { services, isLoading };
  const Host = () => {
    const [selectedServiceConfigId, setSelected] = useState(initiallySelected);
    pearlSelects = (id) => act(() => setSelected(id));
    mockUseServices.mockReturnValue({
      ...agents,
      selectedServiceConfigId,
      updateSelectedServiceConfigId: (id: string) => {
        mockSelect(id);
        setSelected(id);
      },
    });
    return <Sidebar />;
  };
  const { rerender } = render(<Host />);
  return {
    refresh: (next = agents) => {
      agents = next;
      rerender(<Host />);
    },
  };
};

describe('Sidebar tabs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRunningServiceConfigId = null;
    mockArchivedInstances = [];
    mockIsWalletLoading = false;
  });

  it('lists only Connect under Current and the other agents, in order, under Legacy', () => {
    setup(
      [
        pettBro,
        modius,
        agentsFun,
        basius,
        optimus,
        polystrat,
        omenstrat,
        connect,
      ],
      connect.service_config_id,
    );
    expect(tab('Current')).toBeChecked();
    expect(listedAgents()).toEqual(['Connect']);

    clickTab('Legacy');
    const legacyAgents = listedAgents();
    expect(legacyAgents.slice(0, 4)).toEqual([
      'Omenstrat',
      'Polystrat',
      'Optimus',
      'Basius',
    ]);
    expect(legacyAgents.slice(4).sort()).toEqual([
      'Agents.fun',
      'Modius',
      'PettBro by Pett.ai',
    ]);
  });

  it('shows no Legacy tag on the rows', () => {
    setup([connect, omenstrat], omenstrat.service_config_id);
    expect(screen.getAllByText('Legacy')).toHaveLength(1);
  });

  it('keeps "Add Agent" and Auto-Run in both tabs', () => {
    setup([connect, omenstrat], connect.service_config_id);
    for (const name of ['Current', 'Legacy'] as const) {
      clickTab(name);
      expect(screen.getByText('Add Agent')).toBeInTheDocument();
      expect(screen.getByText('auto-run')).toBeInTheDocument();
    }
  });

  it('shows one list and no tabs with only Connect agents', () => {
    setup([connect], connect.service_config_id);
    expect(hasTabs()).toBe(false);
    expect(listedAgents()).toEqual(['Connect']);
  });

  it('shows no tabs when every legacy agent is archived', () => {
    mockArchivedInstances = [omenstrat.service_config_id];
    setup([connect, omenstrat], connect.service_config_id);
    expect(hasTabs()).toBe(false);
    expect(listedAgents()).toEqual(['Connect']);
  });

  it('says there are no Connect agents yet, only under Current', () => {
    setup([omenstrat], omenstrat.service_config_id);
    expect(screen.queryByText('No Connect agents yet')).toBeNull();

    clickTab('Current');
    expect(screen.getByText('No Connect agents yet')).toBeInTheDocument();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it.each([
    ['agents', true, false],
    ['wallet', false, true],
  ])('shows no tabs while the %s load', (_, isLoading, isWalletLoading) => {
    mockIsWalletLoading = isWalletLoading;
    setup([connect, omenstrat], omenstrat.service_config_id, { isLoading });
    expect(hasTabs()).toBe(false);
  });

  it.each(['Current', 'Legacy'] as const)(
    'draws 2 px of track and no shadow around the tabs with %s open',
    (name) => {
      setup([connect, omenstrat], connect.service_config_id);
      clickTab(name);
      const trackRules = styledRulesOf(tabTrack().parentElement!).match(
        /\.ant-segmented\{[^}]*\}/g,
      )!;
      const sidebarTrackRule = trackRules.at(-1);
      expect(sidebarTrackRule).toContain('padding:2px;');
      expect(sidebarTrackRule).toContain('box-shadow:none;');
    },
  );

  it.each([
    ['a Connect and a legacy agent', [connect, omenstrat]],
    ['only a legacy agent', [omenstrat]],
  ])('leaves 12 px above and below the tabs with %s', (_, services) => {
    setup(services, omenstrat.service_config_id);
    clickTab('Current');
    expect(tabTrack().parentElement!.parentElement).toHaveClass('mt-12');
    expect(styledRulesOf(header())).toContain('{padding:16px 16px 12px;}');
  });

  it.each([
    ['there is no legacy agent', [connect], false],
    ['the agents load', [connect, omenstrat], true],
  ])('leaves 16 px above the list while %s', (_, services, isLoading) => {
    setup(services, connect.service_config_id, { isLoading });
    expect(hasTabs()).toBe(false);
    expect(styledRulesOf(header())).toContain('{padding:16px 16px 16px;}');
  });

  it('changes only the list when a tab is clicked', () => {
    setup([connect, omenstrat], connect.service_config_id);
    clickTab('Legacy');
    expect(listedAgents()).toEqual(['Omenstrat']);
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockGotoPage).not.toHaveBeenCalled();
  });

  it('opens the other tab at its top, with the fade of its own list', () => {
    setup([connect, omenstrat], connect.service_config_id);
    const area = screen.getByText('Connect').closest<HTMLElement>('.px-16')!;
    const layout = { scrollTop: 0, scrollHeight: 100, clientHeight: 100 };
    Object.entries(layout).forEach(([key, value]) =>
      Object.defineProperty(area, key, { value, writable: true }),
    );
    const mask = () => styledRulesOf(area).match(/mask-image:[^;]*/)?.[0];
    fireEvent.scroll(area);
    const maskWithoutFade = mask();

    Object.assign(area, { scrollTop: 50, scrollHeight: 300 });
    clickTab('Legacy');

    expect(area.scrollTop).toBe(0);
    expect(maskWithoutFade).not.toContain('transparent');
    expect(mask()).toMatch(/black 0%.*transparent 100%/);
  });

  it("opens on the last selected agent's tab, with its group expanded", () => {
    setup([connect, omenstrat], omenstrat.service_config_id);
    expect(tab('Legacy')).toBeChecked();
    expect(instanceRows()).toHaveLength(1);
  });

  it("opens on the last selected agent's tab when the list arrives later", () => {
    const { refresh } = setup(undefined, omenstrat.service_config_id, {
      isLoading: true,
    });
    refresh({ services: [connect, omenstrat], isLoading: false });
    expect(tab('Legacy')).toBeChecked();
    expect(instanceRows()).toHaveLength(1);
  });

  it("follows Pearl's own selection into the other tab, with the group expanded", () => {
    setup([connect, omenstrat], omenstrat.service_config_id);
    pearlSelects(connect.service_config_id);
    expect(tab('Current')).toBeChecked();
    expect(instanceRows()).toHaveLength(1);
  });

  it("expands Pearl's selection in a tab the user had already opened", () => {
    setup([connect, omenstrat], omenstrat.service_config_id);
    clickTab('Current');
    expect(instanceRows()).toHaveLength(0);

    pearlSelects(connect.service_config_id);
    expect(tab('Current')).toBeChecked();
    expect(instanceRows()).toHaveLength(1);
  });

  it('returns to the tab of a new selection after the user looked at the other one', () => {
    setup([connect, omenstrat, optimus], omenstrat.service_config_id);
    clickTab('Current');
    pearlSelects(optimus.service_config_id);
    expect(tab('Legacy')).toBeChecked();
  });

  it('drops the tabs with the last legacy agent and reopens Legacy when it is restored', () => {
    const { refresh } = setup(
      [connect, omenstrat],
      omenstrat.service_config_id,
    );
    mockArchivedInstances = [omenstrat.service_config_id];
    pearlSelects(connect.service_config_id);
    refresh();
    expect(hasTabs()).toBe(false);
    expect(listedAgents()).toEqual(['Connect']);

    mockArchivedInstances = [];
    pearlSelects(omenstrat.service_config_id);
    expect(tab('Legacy')).toBeChecked();
  });

  it('offers archiving with one agent in each tab', () => {
    setup([connect, omenstrat], connect.service_config_id);
    expect(screen.getByLabelText(/^Archive /)).toBeInTheDocument();
  });

  it('marks the closed tab while an agent in it runs', () => {
    mockRunningServiceConfigId = omenstrat.service_config_id;
    const { refresh } = setup([connect, omenstrat], connect.service_config_id);
    const isMarked = (name: 'Current' | 'Legacy') => {
      const label = tab(name).closest('label')!;
      const hasText = !!within(label).queryByText('Agent is currently running');
      const hasDot = !!label.querySelector('[aria-hidden="true"]');
      expect(hasDot).toBe(hasText);
      // the animated dot of the rows
      expect(within(label).queryByRole('status')).toBeNull();
      return hasDot;
    };
    expect(isMarked('Legacy')).toBe(true);
    expect(isMarked('Current')).toBe(false);

    clickTab('Legacy');
    expect(isMarked('Legacy')).toBe(false);
    expect(isMarked('Current')).toBe(false);

    clickTab('Current');
    expect(isMarked('Legacy')).toBe(true);
    mockRunningServiceConfigId = null;
    refresh();
    expect(isMarked('Legacy')).toBe(false);
  });
});
