import { render } from '@testing-library/react';

import { ApproveWithBackupWallet } from '../../../../../components/AccountRecovery/components/ApproveWithBackupWallet/ApproveWithBackupWallet';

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
    useAccountRecoveryContext: () => ({ safeSwapTransactions: [] }),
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
  it('pads the card body 32px with 88px below (row 187i)', () => {
    const { container } = render(<ApproveWithBackupWallet />);
    expect(container.querySelector('.ant-card-body')).toHaveStyle({
      padding: '32px 32px 88px 32px',
    });
  });
});
