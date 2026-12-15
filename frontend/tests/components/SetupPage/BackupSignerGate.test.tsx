import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BackupSignerGate } from '../../../components/SetupPage/BackupSignerGate';
import { useLatchedBackupSigner } from '../../../context/LatchedBackupSignerContext';
import { getBackupOwnerStatusErrorReason } from '../../../hooks/useBackupOwnerStatus';
import { BackupOwnerStatus } from '../../../types/BackupWallet';
import {
  BACKUP_SIGNER_ADDRESS,
  BACKUP_SIGNER_ADDRESS_2,
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
} from '../../helpers/factories';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockLatchedSigner = {
  state: 'ready',
  backupSignerAddress: BACKUP_SIGNER_ADDRESS,
};
let mockGuard: { latchedSigner: unknown; isBackupSignerError: boolean };

// The data the real useBackupWalletLinkAction decides from.
type StatusQuery = {
  backupOwnerStatus?: BackupOwnerStatus;
  isError: boolean;
  error: Error | null;
};
let mockStatusQuery: StatusQuery;
let mockWallets: {
  masterSafes?: { address: string }[];
  masterEoa?: { address: string };
  isError: boolean;
  error: Error | null;
};
let mockOwners: { safeAddress: string; owners: string[] }[] | undefined;
const mockApplyBackupOwner = jest.fn();
const mockRefetchStatus = jest.fn();
const mockSendToLinkBackupWallet = jest.fn();
const mockLogBackupSignerError = jest.fn();
const mockLogEvent = jest.fn();

jest.mock('../../../hooks/useBackupOwnerStatus', () => ({
  ...jest.requireActual('../../../hooks/useBackupOwnerStatus'),
  useBackupOwnerStatus: () => ({
    ...mockStatusQuery,
    refetch: mockRefetchStatus,
  }),
}));
jest.mock('../../../hooks/useWallet', () => ({
  useMasterWalletContext: () => mockWallets,
}));
jest.mock('../../../hooks/useMultisig', () => ({
  useMultisigs: () => ({
    masterSafesOwners: mockOwners,
    masterSafesOwnersIsError: false,
    masterSafesOwnersError: null,
  }),
}));
jest.mock('../../../hooks/useApplyBackupOwner', () => ({
  useApplyBackupOwner: () => ({ mutateAsync: mockApplyBackupOwner }),
}));

jest.mock('../../../hooks', () => ({
  useBackupSignerGuard: () => mockGuard,
  useBackupWalletLinkAction: jest.requireActual(
    '../../../hooks/useLinkBackupWallet',
  ).useBackupWalletLinkAction,
  useSendToLinkBackupWallet: () => mockSendToLinkBackupWallet,
  useElectronApi: () => ({ logEvent: mockLogEvent }),
  useLogBackupSignerError: (reason: string | null, where: string) =>
    mockLogBackupSignerError(reason, where),
}));

const status = (canonical: string | null): BackupOwnerStatus => ({
  canonical_backup_owner: canonical,
  all_chains_synced: true,
  any_backup_missing: false,
  existing_backup_on_any_chain: false,
  chains: [],
  chains_without_safe: [],
});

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
  mockStatusQuery = {
    backupOwnerStatus: status(BACKUP_SIGNER_ADDRESS),
    isError: false,
    error: null,
  };
  mockWallets = {
    masterSafes: [],
    masterEoa: { address: DEFAULT_EOA_ADDRESS },
    isError: false,
    error: null,
  };
  mockOwners = undefined;
  mockApplyBackupOwner.mockResolvedValue(undefined);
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

    /** Nothing linked and no Pearl Safe yet: the setup wallet must be linked with the password. */
    const needsLink = () => {
      mockStatusQuery = {
        backupOwnerStatus: status(null),
        isError: false,
        error: null,
      };
    };

    it('renders the flow, and logs nothing, when a backup wallet is linked', () => {
      renderReadyGate();

      expect(screen.getByTestId('child')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(mockLogBackupSignerError).toHaveBeenLastCalledWith(null, WHERE);
    });

    it('renders the flow when the latched signer has no address to link', () => {
      needsLink();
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
    });

    it('asks for the password before rendering the flow', () => {
      needsLink();
      renderReadyGate();

      expect(screen.getByTestId('password-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });

    it('links the setup wallet and continues', async () => {
      needsLink();
      renderReadyGate();

      fireEvent.click(screen.getByText('Continue'));

      await waitFor(() =>
        expect(screen.getByTestId('child')).toBeInTheDocument(),
      );
      expect(mockApplyBackupOwner).toHaveBeenCalledWith({
        backup_owner: BACKUP_SIGNER_ADDRESS,
        password: 'correct',
      });
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
    });

    it('passes a failed link back to the modal, logs it and stays', async () => {
      const failure = new Error('offline');
      needsLink();
      mockApplyBackupOwner.mockRejectedValue(failure);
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
      needsLink();
      renderReadyGate();

      fireEvent.click(screen.getByText('Dismiss'));

      expect(mockOnBack).toHaveBeenCalledTimes(1);
      expect(mockApplyBackupOwner).not.toHaveBeenCalled();
    });

    it('does not link when a safe would change, and opens Settings', () => {
      needsLink();
      mockWallets = {
        ...mockWallets,
        masterSafes: [{ address: DEFAULT_SAFE_ADDRESS }],
      };
      mockOwners = [
        {
          safeAddress: DEFAULT_SAFE_ADDRESS,
          owners: [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2],
        },
      ];
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).toHaveBeenCalledWith(false);
    });

    it('shows the retrying error and logs why when the linked status fails to load', () => {
      const error = new Error('HTTP 500');
      mockStatusQuery = { backupOwnerStatus: undefined, isError: true, error };
      renderReadyGate();

      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
      expect(
        screen.getByText(/Couldn.t check your backup wallet/),
      ).toBeInTheDocument();
      expect(mockSendToLinkBackupWallet).not.toHaveBeenCalled();
      expect(mockLogBackupSignerError).toHaveBeenCalledWith(
        getBackupOwnerStatusErrorReason(error),
        WHERE,
      );
    });

    it('waits while the linked status is loading', () => {
      mockStatusQuery = {
        backupOwnerStatus: undefined,
        isError: false,
        error: null,
      };
      renderReadyGate();

      expect(screen.getByTestId('card-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('password-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    });
  });
});
