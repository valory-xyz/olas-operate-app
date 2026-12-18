import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';

import { ApproveWithBackupWallet } from '../../../../../components/AccountRecovery/components/ApproveWithBackupWallet/ApproveWithBackupWallet';
import { REACT_QUERY_KEYS } from '../../../../../constants/reactQueryKeys';
import { RecoveryService } from '../../../../../service/Recovery';
import { SwapSafeTransaction } from '../../../../../types/Recovery';

let mockSafeSwapTransactions: Partial<SwapSafeTransaction>[] = [];

jest.mock('../../../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ error: jest.fn() }),
}));

jest.mock('../../../../../service/Recovery', () => ({
  RecoveryService: { completeRecovery: jest.fn() },
}));

jest.mock(
  '../../../../../components/AccountRecovery/AccountRecoveryProvider',
  () => ({
    useAccountRecoveryContext: () => ({
      safeSwapTransactions: mockSafeSwapTransactions,
    }),
  }),
);

jest.mock(
  '../../../../../components/AccountRecovery/hooks/useWeb3AuthSwapOwner',
  () => ({
    useWeb3AuthSwapOwner: () => ({ openWeb3AuthSwapOwnerModel: jest.fn() }),
  }),
);

jest.mock(
  '../../../../../components/AccountRecovery/components/ApproveWithBackupWallet/AccountRecoveredCompleteModal',
  () => ({ AccountRecoveredCompleteModal: () => null }),
);

jest.mock('../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../helpers/alertMock').alertMock,
}));

const renderWithClient = (queryClient = new QueryClient()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ApproveWithBackupWallet />
    </QueryClientProvider>,
  );

describe('ApproveWithBackupWallet', () => {
  beforeEach(() => {
    mockSafeSwapTransactions = [];
  });

  it('pads the card body 32px with 88px below (row 187i)', () => {
    const { container } = renderWithClient();
    expect(container.querySelector('.ant-card-body')).toHaveStyle({
      padding: '32px 32px 88px 32px',
    });
  });

  it('clears a cached password lock once recovery completes, as the middleware does', async () => {
    jest.useFakeTimers();
    try {
      (RecoveryService.completeRecovery as jest.Mock).mockResolvedValue({});
      mockSafeSwapTransactions = [
        {
          chain: 'gnosis',
          safeAddress: '0x1',
          newMasterEoaAddress: '0x2',
          status: 'completed',
        } as Partial<SwapSafeTransaction>,
      ];
      const queryClient = new QueryClient();
      queryClient.setQueryData(REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY, {
        state: 'locked',
        retry_after: null,
        refused: true,
      });

      renderWithClient(queryClient);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });

      expect(RecoveryService.completeRecovery).toHaveBeenCalledTimes(1);
      expect(
        queryClient.getQueryData(REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY),
      ).toEqual({ state: 'open', retry_after: null });
    } finally {
      jest.useRealTimers();
    }
  });
});
