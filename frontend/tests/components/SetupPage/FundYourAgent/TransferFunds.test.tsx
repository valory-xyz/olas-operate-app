import { render, screen } from '@testing-library/react';

import { TransferFunds } from '../../../../components/SetupPage/FundYourAgent/TransferFunds';
import { AgentMap, AgentType } from '../../../../constants';
import { EvmChainIdMap } from '../../../../constants/chains';

let mockSelectedAgentType: AgentType = AgentMap.PredictTrader;

jest.mock('../../../../hooks', () => ({
  useSetup: () => ({ goto: jest.fn() }),
  useMasterWalletContext: () => ({
    masterEoa: undefined,
    getMasterSafeOf: () => undefined,
    isFetched: false,
  }),
  useServices: () => ({
    selectedAgentConfig: { evmHomeChainId: EvmChainIdMap.Gnosis },
    selectedAgentType: mockSelectedAgentType,
  }),
  useMasterSafeCreationAndTransfer: () => ({
    isPending: false,
    isError: false,
    mutate: jest.fn(),
    isSuccess: false,
    data: undefined,
  }),
}));

jest.mock('../../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));

jest.mock(
  '../../../../components/SetupPage/FundYourAgent/hooks/useTokensFundingStatus',
  () => ({
    useTokensFundingStatus: () => ({
      isFullyFunded: false,
      tokensFundingStatus: {},
      isLoading: false,
    }),
  }),
);

jest.mock('../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../helpers/alertMock').alertMock,
  AgentSetupCompleteModal: () => null,
  BackButton: () => null,
  CardFlex: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  FinishingSetupModal: () => null,
  FundingDescription: () => null,
  MasterSafeCreationFailedModal: () => null,
  TokenRequirementsTable: () => null,
}));

describe('TransferFunds chain warning', () => {
  it('gives the titled Connect custody warning the wide padding (row 44)', () => {
    mockSelectedAgentType = AgentMap.Connect;
    render(<TransferFunds />);

    expect(screen.getByText(/Only send funds on Gnosis Chain/)).toBeVisible();
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });

  it('keeps the one-line warning of other agents compact (row 44)', () => {
    mockSelectedAgentType = AgentMap.PredictTrader;
    render(<TransferFunds />);

    expect(screen.getByTestId('alert')).not.toHaveAttribute('data-wide');
  });
});
