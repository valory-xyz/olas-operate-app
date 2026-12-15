import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BackupSignerGate } from '../../../components/SetupPage/BackupSignerGate';
import { useLatchedBackupSigner } from '../../../context/LatchedBackupSignerContext';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockLatchedSigner = {
  state: 'ready',
  backupSignerAddress: '0x2222222222222222222222222222222222222222',
};
let mockGuard: { latchedSigner: unknown; isBackupSignerError: boolean };

type LinkAction =
  | { action: 'proceed' | 'pending' | 'changesSafe' | 'needsPassword' }
  | { action: 'unreadable'; reason: string };
let mockLinkAction: LinkAction;
const mockLink = jest.fn();
const mockLinkAddress = jest.fn();
const mockSendToLinkBackupWallet = jest.fn();
const mockLogBackupSignerError = jest.fn();
const mockLogEvent = jest.fn();

jest.mock('../../../hooks', () => ({
  useBackupSignerGuard: () => mockGuard,
  useBackupWalletLinkAction: (address?: string) => {
    mockLinkAddress(address);
    return { linkAction: mockLinkAction, link: mockLink };
  },
  useSendToLinkBackupWallet: () => mockSendToLinkBackupWallet,
  useElectronApi: () => ({ logEvent: mockLogEvent }),
  useLogBackupSignerError: (reason: string | null, where: string) =>
    mockLogBackupSignerError(reason, where),
}));

let mockSubmitted: Promise<void> | null = null;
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
      <button
        onClick={() => {
          mockSubmitted = onValidPassword('correct');
          mockSubmitted.catch(() => undefined);
        }}
      >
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

beforeEach(() => {
  jest.clearAllMocks();
  mockLinkAction = { action: 'proceed' };
  mockLink.mockResolvedValue(undefined);
  mockSubmitted = null;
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
    const WHERE = 'while linking during setup';

    it('decides about the latched signer address', () => {
      renderReadyGate();
      expect(mockLinkAddress).toHaveBeenLastCalledWith(
        mockLatchedSigner.backupSignerAddress,
      );
    });

    it('renders the flow, and logs nothing, when there is nothing to link', () => {
      renderReadyGate();

      expect(screen.getByTestId('child')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(mockLogBackupSignerError).toHaveBeenLastCalledWith(null, WHERE);
    });

    it('asks for the password before rendering the flow', () => {
      mockLinkAction = { action: 'needsPassword' };
      renderReadyGate();

      expect(screen.getByTestId('password-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('links the setup wallet and continues', async () => {
      mockLinkAction = { action: 'needsPassword' };
      renderReadyGate();

      fireEvent.click(screen.getByText('Continue'));

      await waitFor(() =>
        expect(screen.getByTestId('child')).toBeInTheDocument(),
      );
      expect(mockLink).toHaveBeenCalledWith('correct');
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
    });

    it('passes a failed link back to the modal, logs it and stays', async () => {
      const failure = new Error('offline');
      mockLinkAction = { action: 'needsPassword' };
      mockLink.mockRejectedValue(failure);
      renderReadyGate();

      fireEvent.click(screen.getByText('Continue'));

      await expect(mockSubmitted).rejects.toBe(failure);
      expect(mockLogEvent).toHaveBeenCalledWith(
        'Backup wallet link failed during setup: offline',
      );
      expect(screen.getByTestId('password-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('dismissing returns to the previous step', () => {
      mockLinkAction = { action: 'needsPassword' };
      renderReadyGate();

      fireEvent.click(screen.getByText('Dismiss'));

      expect(mockOnBack).toHaveBeenCalledTimes(1);
      expect(mockLink).not.toHaveBeenCalled();
    });

    it('does not link when a safe would change, and opens Settings', () => {
      mockLinkAction = { action: 'changesSafe' };
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).toHaveBeenCalledWith(false);
    });

    it('shows the retrying error and logs why when a read fails', () => {
      mockLinkAction = {
        action: 'unreadable',
        reason: 'Failed to read Safe owners: rpc down',
      };
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(
        screen.getByText(/Couldn.t check your backup wallet/),
      ).toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).not.toHaveBeenCalled();
      expect(mockLogBackupSignerError).toHaveBeenCalledWith(
        'Failed to read Safe owners: rpc down',
        WHERE,
      );
    });

    it('waits while the decision is pending', () => {
      mockLinkAction = { action: 'pending' };
      renderReadyGate();

      expect(screen.getByTestId('card-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });
  });
});
