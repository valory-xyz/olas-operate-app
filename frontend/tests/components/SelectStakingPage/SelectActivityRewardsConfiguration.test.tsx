import { fireEvent, render, screen } from '@testing-library/react';

import { SelectActivityRewardsConfiguration } from '../../../components/SelectStakingPage/components/SelectActivityRewardsConfiguration';
import { useCanMigrate } from '../../../components/SelectStakingPage/hooks/useCanMigrate';
import { StakingProgramId } from '../../../constants';
import { useStakingContracts, useStakingProgram } from '../../../hooks';
import {
  DEFAULT_STAKING_PROGRAM_ID,
  SECOND_STAKING_PROGRAM_ID,
} from '../../helpers/factories';

jest.mock('../../../hooks', () => ({
  usePageState: jest.fn(() => ({ goto: jest.fn() })),
  useStakingContracts: jest.fn(),
  useStakingContractDetails: jest.fn(() => ({
    stakingContractInfo: undefined,
    isRewardsAvailable: true,
  })),
  useStakingProgram: jest.fn(() => ({})),
}));

jest.mock('../../../components/StakingContractCard', () => ({
  StakingContractCard: ({
    stakingProgramId,
    renderAction,
  }: {
    stakingProgramId: string;
    renderAction?: () => React.ReactNode;
  }) => <div data-testid={`card-${stakingProgramId}`}>{renderAction?.()}</div>,
}));

jest.mock(
  '../../../components/SelectStakingPage/components/CooldownTooltip',
  () => ({
    CooldownContentTooltip: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="cooldown-tooltip">{children}</div>
    ),
  }),
);

jest.mock(
  '../../../components/SelectStakingPage/components/SelectStakingButton',
  () => ({ SelectStakingButton: () => null }),
);

jest.mock('../../../components/SelectStakingPage/hooks/useCanMigrate', () => ({
  MigrateButtonText: {
    AgentInCooldownPeriod: 'Agent in cooldown period',
    NoSlotsAvailable: 'No slots available',
    SelectContract: 'Select',
    CurrentContract: 'Current',
    CurrentlyRunning: 'Agent is currently running',
  },
  useCanMigrate: jest.fn(() => ({ canMigrate: true, buttonText: 'Select' })),
}));

const mockUseAreOmenstratContractsFull = jest.fn(() => false);
jest.mock(
  '../../../components/SelectStakingPage/hooks/useAreOmenstratContractsFull',
  () => ({
    useAreOmenstratContractsFull: () => mockUseAreOmenstratContractsFull(),
  }),
);

jest.mock('../../../components/NoStakingRewardsAlert', () => ({
  NoStakingRewardsAlert: () => null,
}));

jest.mock('../../../components/ui', () => ({
  Alert: ({
    message,
    type,
    action,
  }: {
    message: string;
    type: string;
    action?: React.ReactNode;
  }) => (
    <div data-testid={`alert-${type}`}>
      {message}
      {action}
    </div>
  ),
  MainContentContainer: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

const mockUseStakingContracts = useStakingContracts as jest.MockedFunction<
  typeof useStakingContracts
>;

const mockRetry = jest.fn();

const setup = ({
  orderedStakingProgramIds = [],
  stakingContractIds = orderedStakingProgramIds.filter(
    (id) => id !== 'no_staking',
  ),
  isStakingContractsLoaded = true,
  isStakingContractsError = false,
}: {
  orderedStakingProgramIds?: string[];
  stakingContractIds?: string[];
  isStakingContractsLoaded?: boolean;
  isStakingContractsError?: boolean;
} = {}) => {
  mockUseStakingContracts.mockReturnValue({
    currentStakingProgramId: null,
    orderedStakingProgramIds,
    stakingContractIds,
    isStakingContractsLoaded,
    isStakingContractsError,
    retryStakingContracts: mockRetry,
  } as ReturnType<typeof useStakingContracts>);
  return render(
    <SelectActivityRewardsConfiguration
      mode="onboard"
      currentStakingProgramId={null}
    />,
  );
};

describe('SelectActivityRewardsConfiguration — empty state (OPE-1919)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows an info alert when no contract is compatible with the service', () => {
    setup({ orderedStakingProgramIds: [], isStakingContractsLoaded: true });
    expect(screen.getByTestId('alert-info')).toHaveTextContent(
      'No compatible staking contracts are available for this agent yet.',
    );
  });

  it('shows nothing while the compatible list is still loading', () => {
    setup({ orderedStakingProgramIds: [], isStakingContractsLoaded: false });
    expect(screen.queryByTestId('alert-info')).not.toBeInTheDocument();
  });

  it('renders a card per compatible contract and no alert', () => {
    setup({
      orderedStakingProgramIds: [
        DEFAULT_STAKING_PROGRAM_ID,
        SECOND_STAKING_PROGRAM_ID,
      ],
    });
    expect(
      screen.getByTestId(`card-${DEFAULT_STAKING_PROGRAM_ID}`),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId(`card-${SECOND_STAKING_PROGRAM_ID}`),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('alert-info')).not.toBeInTheDocument();
  });

  it('shows an error alert with a working Retry when the multisig type could not be verified', () => {
    setup({ isStakingContractsError: true });
    expect(screen.getByTestId('alert-error')).toHaveTextContent(
      'Could not verify which staking contracts your agent can use.',
    );
    expect(screen.queryByTestId('alert-info')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  // Review regression: the alert and the cards must agree within a single
  // committed frame — no empty-state flash on first load, and no alert above
  // a still-populated list when the compatible set collapses.
  it('does not flash the empty-state alert on the first loaded render with a non-empty list', () => {
    setup({ orderedStakingProgramIds: [DEFAULT_STAKING_PROGRAM_ID] });
    expect(screen.queryByTestId('alert-info')).not.toBeInTheDocument();
    expect(
      screen.getByTestId(`card-${DEFAULT_STAKING_PROGRAM_ID}`),
    ).toBeInTheDocument();
  });

  it('removes the cards in the same render that shows the empty-state alert', () => {
    const { rerender } = setup({
      orderedStakingProgramIds: [DEFAULT_STAKING_PROGRAM_ID],
    });
    mockUseStakingContracts.mockReturnValue({
      currentStakingProgramId: null,
      orderedStakingProgramIds: [],
      stakingContractIds: [],
      isStakingContractsLoaded: true,
      isStakingContractsError: false,
      retryStakingContracts: mockRetry,
    } as ReturnType<typeof useStakingContracts>);
    rerender(
      <SelectActivityRewardsConfiguration
        mode="onboard"
        currentStakingProgramId={null}
      />,
    );
    expect(screen.getByTestId('alert-info')).toBeInTheDocument();
    expect(
      screen.queryByTestId(`card-${DEFAULT_STAKING_PROGRAM_ID}`),
    ).not.toBeInTheDocument();
  });

  it('still says no contract is compatible when the list holds only Unstaked', () => {
    setup({ orderedStakingProgramIds: ['no_staking'] });
    expect(screen.getByTestId('alert-info')).toBeInTheDocument();
    expect(screen.getByTestId('card-no_staking')).toBeInTheDocument();
  });

  it('keeps the existing card order when the same ids arrive re-sorted', () => {
    const { rerender } = setup({
      orderedStakingProgramIds: [
        DEFAULT_STAKING_PROGRAM_ID,
        SECOND_STAKING_PROGRAM_ID,
      ],
    });
    mockUseStakingContracts.mockReturnValue({
      currentStakingProgramId: SECOND_STAKING_PROGRAM_ID,
      orderedStakingProgramIds: [
        SECOND_STAKING_PROGRAM_ID,
        DEFAULT_STAKING_PROGRAM_ID,
      ],
      stakingContractIds: [
        SECOND_STAKING_PROGRAM_ID,
        DEFAULT_STAKING_PROGRAM_ID,
      ],
      isStakingContractsLoaded: true,
      isStakingContractsError: false,
      retryStakingContracts: mockRetry,
    } as ReturnType<typeof useStakingContracts>);
    rerender(
      <SelectActivityRewardsConfiguration
        mode="onboard"
        currentStakingProgramId={SECOND_STAKING_PROGRAM_ID}
      />,
    );
    const cards = screen.getAllByTestId(/^card-/);
    expect(cards.map((el) => el.getAttribute('data-testid'))).toEqual([
      `card-${DEFAULT_STAKING_PROGRAM_ID}`,
      `card-${SECOND_STAKING_PROGRAM_ID}`,
    ]);
  });
});

describe('SelectActivityRewardsConfiguration — Omenstrat contracts full', () => {
  const HINT =
    'All new Omenstrat contracts are full. You can stake a Connect agent on Gnosis instead.';

  beforeEach(() => jest.clearAllMocks());

  it('points at Connect when every new Omenstrat contract is full', () => {
    mockUseAreOmenstratContractsFull.mockReturnValue(true);
    setup({ orderedStakingProgramIds: [DEFAULT_STAKING_PROGRAM_ID] });

    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it('says nothing while a slot is free', () => {
    mockUseAreOmenstratContractsFull.mockReturnValue(false);
    setup({ orderedStakingProgramIds: [DEFAULT_STAKING_PROGRAM_ID] });

    expect(screen.queryByText(HINT)).toBeNull();
  });
});

describe('SelectActivityRewardsConfiguration — switch action (rows 115c-115e)', () => {
  const renderMigrate = (
    buttonText: string,
    canMigrate: boolean,
    currentStakingProgramId: StakingProgramId | null = null,
  ) => {
    (useCanMigrate as jest.Mock).mockReturnValue({ buttonText, canMigrate });
    (useStakingProgram as jest.Mock).mockReturnValue({
      setStakingProgramIdToMigrateTo: jest.fn(),
    });
    mockUseStakingContracts.mockReturnValue({
      orderedStakingProgramIds: [DEFAULT_STAKING_PROGRAM_ID],
      stakingContractIds: [DEFAULT_STAKING_PROGRAM_ID],
      isStakingContractsLoaded: true,
      isStakingContractsError: false,
      retryStakingContracts: mockRetry,
    } as unknown as ReturnType<typeof useStakingContracts>);
    return render(
      <SelectActivityRewardsConfiguration
        mode="migrate"
        currentStakingProgramId={currentStakingProgramId}
      />,
    );
  };

  it('shows the current contract as a disabled neutral middle button', () => {
    renderMigrate('Current', false, DEFAULT_STAKING_PROGRAM_ID);
    const button = screen.getByRole('button', { name: 'Current' });
    expect(button).toBeDisabled();
    expect(button).toHaveClass('ant-btn-default');
    expect(button).not.toHaveClass('ant-btn-lg');
  });

  it('shows an available contract as a primary middle button', () => {
    renderMigrate('Select', true);
    const button = screen.getByRole('button', { name: 'Select' });
    expect(button).toHaveClass('ant-btn-primary');
    expect(button).not.toHaveClass('ant-btn-lg');
  });

  it.each(['No slots available', 'Agent is currently running'])(
    'says "%s" in a status box instead of a disabled button',
    (text) => {
      renderMigrate(text, false);
      expect(screen.queryByRole('button', { name: text })).toBeNull();
      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  it('keeps the cooldown tooltip and info icon on the status box', () => {
    renderMigrate('Agent in cooldown period', false);
    expect(screen.queryByRole('button')).toBeNull();
    const box = screen.getByText(/Agent in cooldown period/);
    expect(screen.getByTestId('cooldown-tooltip')).toContainElement(box);
    expect(box.querySelector('.anticon-info-circle')).toBeTruthy();
    expect(box).toHaveStyle({ gap: '8px' });
  });
});
