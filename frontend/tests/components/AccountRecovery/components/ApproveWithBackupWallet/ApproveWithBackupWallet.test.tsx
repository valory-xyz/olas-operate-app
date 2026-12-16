import { render, screen } from '@testing-library/react';

import { ApproveWithBackupWallet } from '../../../../../components/AccountRecovery/components/ApproveWithBackupWallet/ApproveWithBackupWallet';
import { SupportedMiddlewareChainMap } from '../../../../../constants/chains';
import { SwapSafeTransaction } from '../../../../../types/Recovery';
import {
  AGENT_KEY_ADDRESS,
  BACKUP_SIGNER_ADDRESS,
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
} from '../../../../helpers/factories';

const mockSafeSwapTransactions = jest.fn<SwapSafeTransaction[], []>(() => []);

jest.mock('@tanstack/react-query', () => ({
  useMutation: () => ({ mutateAsync: jest.fn() }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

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
      safeSwapTransactions: mockSafeSwapTransactions(),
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

describe('ApproveWithBackupWallet', () => {
  beforeEach(() => {
    mockSafeSwapTransactions.mockReturnValue([]);
  });

  it('pads the card body 32px with 88px below (row 187i)', () => {
    const { container } = render(<ApproveWithBackupWallet />);
    expect(container.querySelector('.ant-card-body')).toHaveStyle({
      padding: '32px 32px 88px 32px',
    });
  });

  it('draws Retry Failed as a filled danger button once a transaction fails (rows 60a-60h)', () => {
    mockSafeSwapTransactions.mockReturnValue([
      {
        chain: SupportedMiddlewareChainMap.gnosis,
        signerAddress: BACKUP_SIGNER_ADDRESS,
        safeAddress: DEFAULT_SAFE_ADDRESS,
        oldMasterEoaAddress: DEFAULT_EOA_ADDRESS,
        newMasterEoaAddress: AGENT_KEY_ADDRESS,
        status: 'failed',
      },
    ]);
    render(<ApproveWithBackupWallet />);

    const retryButton = screen.getByRole('button', { name: /Retry Failed/ });
    expect(retryButton).toHaveClass('ant-btn-primary');
    expect(retryButton).toHaveClass('ant-btn-dangerous');
  });
});
