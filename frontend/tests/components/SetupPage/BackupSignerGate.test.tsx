import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BackupSignerGate } from '../../../components/SetupPage/BackupSignerGate';
import { useLatchedBackupSigner } from '../../../context/LatchedBackupSignerContext';
import { BACKUP_WALLET_LINK_CHECK } from '../../../utils/safe';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockLatchedSigner = {
  state: 'ready',
  backupSignerAddress: '0x2222222222222222222222222222222222222222',
};
let mockGuard: { latchedSigner: unknown; isBackupSignerError: boolean };

let mockBackupOwnerStatus: {
  backupOwnerStatus?: { canonical_backup_owner: string | null };
  isError: boolean;
  error?: Error | null;
};
let mockLinkCheck: string | null;
const mockLink = jest.fn();
const mockLinkAddress = jest.fn();
const mockSendToLinkBackupWallet = jest.fn();
const mockLogBackupSignerError = jest.fn();

jest.mock('../../../hooks', () => ({
  useBackupSignerGuard: () => mockGuard,
  useBackupOwnerStatus: () => mockBackupOwnerStatus,
  useLinkBackupWallet: (address?: string) => {
    mockLinkAddress(address);
    return {
      linkCheck: mockLinkCheck,
      linkCheckErrorReason:
        mockLinkCheck === 'error'
          ? 'Failed to read Safe owners: rpc down'
          : null,
      link: mockLink,
    };
  },
  useSendToLinkBackupWallet: () => mockSendToLinkBackupWallet,
  getBackupOwnerStatusErrorReason: jest.requireActual(
    '../../../hooks/useBackupOwnerStatus',
  ).getBackupOwnerStatusErrorReason,
  BACKUP_OWNER_STATUS_READ_STATE: jest.requireActual(
    '../../../hooks/useBackupOwnerStatus',
  ).BACKUP_OWNER_STATUS_READ_STATE,
  getBackupOwnerStatusReadState: jest.requireActual(
    '../../../hooks/useBackupOwnerStatus',
  ).getBackupOwnerStatusReadState,
  useLogBackupSignerError: (reason: string | null, where: string) =>
    mockLogBackupSignerError(reason, where),
}));

jest.mock('../../../components/ui', () => ({
  CardSkeleton: () => <div data-testid="card-skeleton" />,
  BackButton: ({ onPrev }: { onPrev: () => void }) => (
    <button onClick={onPrev}>Back</button>
  ),
  cardStyles: {},
  Alert: ({ message }: { message?: React.ReactNode }) => (
    <div role="alert">{message}</div>
  ),
  BackupWalletPasswordModal: ({
    onValidPassword,
    onClose,
  }: {
    onValidPassword: (password: string) => Promise<void>;
    onClose: () => void;
  }) => (
    <div data-testid="password-modal">
      <button onClick={() => onValidPassword('correct').catch(() => undefined)}>
        Continue
      </button>
      <button onClick={onClose}>Dismiss</button>
    </div>
  ),
}));

const mockOnBack = jest.fn();

const Child = () => {
  const latched = useLatchedBackupSigner();
  return <div data-testid="child">{JSON.stringify(latched)}</div>;
};

const LINKED = {
  canonical_backup_owner: mockLatchedSigner.backupSignerAddress,
};
const NONE_LINKED = { canonical_backup_owner: null };

beforeEach(() => {
  jest.clearAllMocks();
  mockBackupOwnerStatus = { backupOwnerStatus: LINKED, isError: false };
  mockLinkCheck = BACKUP_WALLET_LINK_CHECK.Allowed;
  mockLink.mockResolvedValue(undefined);
});

describe('BackupSignerGate', () => {
  it('shows a loader while the backup signer is unsettled', () => {
    mockGuard = { latchedSigner: null, isBackupSignerError: false };
    render(
      <BackupSignerGate onBack={mockOnBack}>
        {() => <Child />}
      </BackupSignerGate>,
    );

    expect(screen.getByTestId('card-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('child')).not.toBeInTheDocument();
  });

  it('shows a retrying error when the Safe owners can not be read', () => {
    mockGuard = { latchedSigner: null, isBackupSignerError: true };
    render(
      <BackupSignerGate onBack={mockOnBack}>
        {() => <Child />}
      </BackupSignerGate>,
    );

    expect(
      screen.getByText(/Couldn.t check your backup wallet/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('child')).not.toBeInTheDocument();
  });

  it("offers the screen's own Back on the error view", () => {
    mockGuard = { latchedSigner: null, isBackupSignerError: true };
    render(
      <BackupSignerGate onBack={mockOnBack}>
        {() => <Child />}
      </BackupSignerGate>,
    );

    fireEvent.click(screen.getByText('Back'));
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });

  it('renders children with the latched signer and shares it through the context', () => {
    mockGuard = {
      latchedSigner: mockLatchedSigner,
      isBackupSignerError: false,
    };
    const children = jest.fn(() => <Child />);
    render(<BackupSignerGate onBack={mockOnBack}>{children}</BackupSignerGate>);

    expect(children).toHaveBeenCalledWith(mockLatchedSigner);
    expect(screen.getByTestId('child')).toHaveTextContent(
      JSON.stringify(mockLatchedSigner),
    );
  });

  describe('linking the setup backup wallet', () => {
    const renderReadyGate = () => {
      mockGuard = {
        latchedSigner: mockLatchedSigner,
        isBackupSignerError: false,
      };
      return render(
        <BackupSignerGate onBack={mockOnBack}>
          {() => <Child />}
        </BackupSignerGate>,
      );
    };

    it('asks for the password when no wallet is linked, before rendering the flow', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      renderReadyGate();

      expect(screen.getByTestId('password-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('links the setup wallet and continues', async () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      renderReadyGate();

      fireEvent.click(screen.getByText('Continue'));

      await waitFor(() =>
        expect(screen.getByTestId('child')).toBeInTheDocument(),
      );
      expect(mockLink).toHaveBeenCalledWith('correct');
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
    });

    it('keeps the modal open when linking fails', async () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      mockLink.mockRejectedValue(new Error('offline'));
      renderReadyGate();

      fireEvent.click(screen.getByText('Continue'));

      await waitFor(() => expect(mockLink).toHaveBeenCalled());
      expect(screen.getByTestId('password-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('dismissing returns to the previous step', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      renderReadyGate();

      fireEvent.click(screen.getByText('Dismiss'));

      expect(mockOnBack).toHaveBeenCalledTimes(1);
      expect(mockLink).not.toHaveBeenCalled();
    });

    it('does not ask once a wallet is linked', () => {
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.getByTestId('child')).toBeInTheDocument();
    });

    it('does not link when a safe would change, and opens Settings', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      mockLinkCheck = BACKUP_WALLET_LINK_CHECK.ChangesSafe;
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).toHaveBeenCalledWith(false);
    });

    it('owner read failure does not link', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      mockLinkCheck = BACKUP_WALLET_LINK_CHECK.Error;
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(
        screen.getByText(/Couldn.t check your backup wallet/),
      ).toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).not.toHaveBeenCalled();
      expect(mockLogBackupSignerError).toHaveBeenCalledWith(
        'Failed to read Safe owners: rpc down',
        'while linking during setup',
      );
    });

    it('shows the retrying error when the backup status cannot be read', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: undefined,
        isError: true,
        error: new Error('HTTP 500'),
      };
      renderReadyGate();

      expect(
        screen.getByText(/Couldn.t check your backup wallet/),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
      expect(mockLogBackupSignerError).toHaveBeenCalledWith(
        'Failed to read the linked backup wallet: HTTP 500',
        'while linking during setup',
      );
    });

    it('keeps the screen when a refetch fails over status read before', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: LINKED,
        isError: true,
        error: new Error('HTTP 500'),
      };
      renderReadyGate();

      expect(screen.getByTestId('child')).toBeInTheDocument();
      expect(
        screen.queryByText(/Couldn.t check your backup wallet/),
      ).not.toBeInTheDocument();
      expect(mockLogBackupSignerError).toHaveBeenLastCalledWith(
        null,
        'while linking during setup',
      );
    });

    it('logs nothing while linking proceeds normally', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      renderReadyGate();

      expect(mockLogBackupSignerError).toHaveBeenLastCalledWith(
        null,
        'while linking during setup',
      );
    });

    it('renders the flow when a wallet is linked, whatever the owners read', () => {
      mockLinkCheck = BACKUP_WALLET_LINK_CHECK.Error;
      renderReadyGate();

      expect(screen.getByTestId('child')).toBeInTheDocument();
      expect(
        screen.queryByText(/Couldn.t check your backup wallet/),
      ).not.toBeInTheDocument();
      expect(mockLogBackupSignerError).toHaveBeenLastCalledWith(
        null,
        'while linking during setup',
      );
    });

    it('links the latched signer address', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      renderReadyGate();

      expect(mockLinkAddress).toHaveBeenLastCalledWith(
        mockLatchedSigner.backupSignerAddress,
      );
    });

    it('renders the flow without linking when the signer has no address', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      mockGuard = {
        latchedSigner: { state: 'ready' },
        isBackupSignerError: false,
      };
      render(
        <BackupSignerGate onBack={mockOnBack}>
          {() => <Child />}
        </BackupSignerGate>,
      );

      expect(screen.getByTestId('child')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(mockLink).not.toHaveBeenCalled();
    });

    it('waits while the Safe owners load', () => {
      mockBackupOwnerStatus = {
        backupOwnerStatus: NONE_LINKED,
        isError: false,
      };
      mockLinkCheck = BACKUP_WALLET_LINK_CHECK.Loading;
      renderReadyGate();

      expect(screen.getByTestId('card-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('waits for the backup status before deciding', () => {
      mockBackupOwnerStatus = { backupOwnerStatus: undefined, isError: false };
      renderReadyGate();

      expect(screen.getByTestId('card-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });
  });
});
