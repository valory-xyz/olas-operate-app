import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { SetupBackupSigner } from '../../../../../components/SetupPage/Create/SetupBackupSigner';
import { SetupCard } from '../../../../../components/ui/SetupCard';
import { SETUP_SCREEN } from '../../../../../constants/setupScreen';
import { BackupWalletError } from '../../../../../service/BackupWalletService';
import { BACKUP_SIGNER_ADDRESS } from '../../../../helpers/factories';

jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();
const mockSetIsReplacingBackup = jest.fn();
const mockSetBackupSigner = jest.fn();
const mockLogEvent = jest.fn();
let mockIsReplacingBackup = false;
const mockApplyBackupDuringSetup = jest.fn();
const mockError = jest.fn();
let mockIsWeb3AuthEnabled = true;
let mockIsWeb3AuthStatusLoading = false;
const mockUseLatchedWeb3AuthEnabled = jest.fn<
  boolean | undefined,
  [string | null]
>(() => (mockIsWeb3AuthStatusLoading ? undefined : mockIsWeb3AuthEnabled));

// Expose the onFinish each child was rendered with so tests can invoke it.
const capturedProps: {
  web3AuthOnFinish?: (address: string) => Promise<void> | void;
  manualOnFinish?: (address: string) => Promise<void> | void;
  manualIsWeb3AuthEnabled?: boolean;
  setUpManually?: () => void;
} = {};

jest.mock('../../../../../hooks', () => ({
  useSetup: () => ({
    goto: mockGoto,
    setPassword: mockSetPassword,
    isReplacingBackup: mockIsReplacingBackup,
    setIsReplacingBackup: mockSetIsReplacingBackup,
    setBackupSigner: mockSetBackupSigner,
  }),
  useElectronApi: () => ({ logEvent: mockLogEvent }),
  useApplyBackupDuringSetup: () => mockApplyBackupDuringSetup,
  useLatchedWeb3AuthEnabled: (key: string | null) =>
    mockUseLatchedWeb3AuthEnabled(key),
}));

jest.mock('../../../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ error: mockError }),
}));

jest.mock(
  '../../../../../components/SetupPage/Create/SetupBackupSigner/BackupWalletWeb3Auth',
  () => ({
    Web3AuthCaption: ({ isBelowCard }: { isBelowCard?: boolean }) => (
      <p data-testid="web3auth-caption" data-below-card={isBelowCard} />
    ),
    BackupWalletWeb3Auth: (props: {
      onFinish: (address: string) => Promise<void> | void;
      onSetUpManuallyClick: () => void;
      hasCaption?: boolean;
    }) => {
      capturedProps.web3AuthOnFinish = props.onFinish;
      capturedProps.setUpManually = props.onSetUpManuallyClick;
      return (
        <div data-testid="web3auth" data-has-caption={props.hasCaption}>
          <button
            data-testid="web3auth-finish"
            onClick={() => props.onFinish(BACKUP_SIGNER_ADDRESS)}
          >
            finish
          </button>
          <button
            data-testid="switch-manual"
            onClick={props.onSetUpManuallyClick}
          >
            manual
          </button>
        </div>
      );
    },
  }),
);

jest.mock(
  '../../../../../components/SetupPage/Create/SetupBackupSigner/BackupWalletManual',
  () => ({
    BackupWalletManualCaption: () => <p data-testid="manual-caption" />,
    BackupWalletManual: (props: {
      onFinish: (address: string) => Promise<void> | void;
      isWeb3AuthEnabled: boolean;
    }) => {
      capturedProps.manualOnFinish = props.onFinish;
      capturedProps.manualIsWeb3AuthEnabled = props.isWeb3AuthEnabled;
      return (
        <div data-testid="manual">
          <button
            data-testid="manual-finish"
            onClick={() => props.onFinish(BACKUP_SIGNER_ADDRESS)}
          >
            finish
          </button>
        </div>
      );
    },
  }),
);

jest.mock(
  '../../../../../components/SetupPage/Create/SetupCreateHeader',
  () => ({
    SetupCreateHeader: () => <div />,
  }),
);

jest.mock('../../../../../components/ui', () => ({
  CardFlex: ({
    children,
    $padding,
  }: {
    children?: React.ReactNode;
    $padding?: string;
  }) => (
    <div data-testid="card" data-padding={$padding}>
      {children}
    </div>
  ),
  SetupCard: jest.requireActual('../../../../../components/ui/SetupCard')
    .SetupCard,
}));

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SetupBackupSigner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedProps.web3AuthOnFinish = undefined;
    capturedProps.manualOnFinish = undefined;
    mockIsWeb3AuthEnabled = true;
    mockIsWeb3AuthStatusLoading = false;
    mockIsReplacingBackup = false;
  });

  it('shows neither view while the Web3Auth status loads, so a typed address is never swapped out', () => {
    mockIsWeb3AuthEnabled = false;
    mockIsWeb3AuthStatusLoading = true;
    const { container } = render(<SetupBackupSigner />);
    expect(container.querySelector('.ant-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('manual')).not.toBeInTheDocument();
    expect(screen.queryByTestId('web3auth')).not.toBeInTheDocument();
  });

  it('decides Web3Auth once for this step (its own latch key)', () => {
    render(<SetupBackupSigner />);
    expect(mockUseLatchedWeb3AuthEnabled).toHaveBeenCalledWith(
      SETUP_SCREEN.SetupBackupSigner,
    );
    expect(mockUseLatchedWeb3AuthEnabled).not.toHaveBeenCalledWith(null);
  });

  it('renders Web3Auth path by default', () => {
    render(<SetupBackupSigner />);
    expect(screen.getByTestId('web3auth')).toBeInTheDocument();
    expect(screen.queryByTestId('manual')).not.toBeInTheDocument();
  });

  it('switches to manual when user clicks "Provide Existing Backup Wallet"', () => {
    render(<SetupBackupSigner />);
    fireEvent.click(screen.getByTestId('switch-manual'));
    expect(screen.getByTestId('manual')).toBeInTheDocument();
    // The latched decision reaches the address screen, so its Google/Apple link shows.
    expect(capturedProps.manualIsWeb3AuthEnabled).toBe(true);
  });

  it('on Web3Auth finish: calls applyBackupDuringSetup then navigates to AgentOnboarding', async () => {
    mockApplyBackupDuringSetup.mockResolvedValueOnce(undefined);
    render(<SetupBackupSigner />);

    fireEvent.click(screen.getByTestId('web3auth-finish'));

    await waitFor(() =>
      expect(mockApplyBackupDuringSetup).toHaveBeenCalledWith(
        BACKUP_SIGNER_ADDRESS,
      ),
    );
    await waitFor(() =>
      expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
    );
    expect(mockError).not.toHaveBeenCalled();
  });

  it('on manual finish: calls applyBackupDuringSetup then navigates to AgentOnboarding', async () => {
    mockApplyBackupDuringSetup.mockResolvedValueOnce(undefined);
    render(<SetupBackupSigner />);

    fireEvent.click(screen.getByTestId('switch-manual'));
    fireEvent.click(screen.getByTestId('manual-finish'));

    await waitFor(() =>
      expect(mockApplyBackupDuringSetup).toHaveBeenCalledWith(
        BACKUP_SIGNER_ADDRESS,
      ),
    );
    await waitFor(() =>
      expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
    );
  });

  it('on apply failure: shows error message and still navigates (non-blocking)', async () => {
    mockApplyBackupDuringSetup.mockRejectedValueOnce(new Error('boom'));
    render(<SetupBackupSigner />);

    fireEvent.click(screen.getByTestId('web3auth-finish'));

    await waitFor(() => expect(mockError).toHaveBeenCalledWith('boom'));
    await waitFor(() =>
      expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
    );
    // Nothing will retry it, so the password isn't kept; the failure is logged.
    expect(mockSetPassword).toHaveBeenCalledWith(null);
    expect(mockLogEvent).toHaveBeenCalledWith(
      'Backup wallet apply during setup failed (UNKNOWN): boom',
    );
  });

  describe('when replacing an ignored Google/Apple pick', () => {
    beforeEach(() => {
      mockIsWeb3AuthEnabled = false;
      mockIsReplacingBackup = true;
    });

    it('stays on the step, keeping the password, when the apply fails, and logs the code', async () => {
      mockApplyBackupDuringSetup.mockRejectedValueOnce(
        new BackupWalletError('Network error', 'NETWORK_ERROR'),
      );
      render(<SetupBackupSigner />);

      fireEvent.click(screen.getByTestId('manual-finish'));

      await waitFor(() =>
        expect(mockError).toHaveBeenCalledWith('Network error'),
      );
      expect(mockLogEvent).toHaveBeenCalledWith(
        'Backup wallet apply during setup failed (NETWORK_ERROR): Network error',
      );
      // Canonical still holds the old backup: the user must be able to retry.
      expect(mockGoto).not.toHaveBeenCalled();
      expect(mockSetPassword).not.toHaveBeenCalled();
      expect(mockSetIsReplacingBackup).not.toHaveBeenCalled();
      expect(mockSetBackupSigner).not.toHaveBeenCalled();
    });

    it('moves on once the apply succeeds', async () => {
      mockApplyBackupDuringSetup.mockResolvedValueOnce(undefined);
      render(<SetupBackupSigner />);

      fireEvent.click(screen.getByTestId('manual-finish'));

      await waitFor(() =>
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
      );
      expect(mockSetIsReplacingBackup).toHaveBeenCalledWith(false);
      expect(mockSetBackupSigner).toHaveBeenCalledWith({
        address: BACKUP_SIGNER_ADDRESS,
        type: 'manual',
      });
    });

    it('keeps the Google/Apple type when a replacement through Web3Auth succeeds', async () => {
      mockIsWeb3AuthEnabled = true;
      mockApplyBackupDuringSetup.mockResolvedValueOnce(undefined);
      render(<SetupBackupSigner />);

      fireEvent.click(screen.getByTestId('web3auth-finish'));

      await waitFor(() =>
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
      );
      expect(mockSetBackupSigner).toHaveBeenCalledWith({
        address: BACKUP_SIGNER_ADDRESS,
        type: 'web3auth',
      });
    });
  });

  describe('when Web3Auth is disabled', () => {
    beforeEach(() => {
      mockIsWeb3AuthEnabled = false;
    });

    it('shows address entry directly and no Google/Apple option', () => {
      render(<SetupBackupSigner />);
      expect(screen.getByTestId('manual')).toBeInTheDocument();
      expect(screen.queryByTestId('web3auth')).not.toBeInTheDocument();
      expect(capturedProps.manualIsWeb3AuthEnabled).toBe(false);
    });

    it('on manual finish: applies the backup and navigates to AgentOnboarding', async () => {
      mockApplyBackupDuringSetup.mockResolvedValueOnce(undefined);
      render(<SetupBackupSigner />);

      fireEvent.click(screen.getByTestId('manual-finish'));

      await waitFor(() =>
        expect(mockApplyBackupDuringSetup).toHaveBeenCalledWith(
          BACKUP_SIGNER_ADDRESS,
        ),
      );
      await waitFor(() =>
        expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.AgentOnboarding),
      );
    });
  });

  describe('layout', () => {
    it('pads the card 32px (row 210a)', () => {
      render(<SetupBackupSigner />);
      expect(screen.getByTestId('card')).toHaveAttribute(
        'data-padding',
        '32px',
      );
    });

    it('sets the description in the secondary text colour (row 210b)', () => {
      render(<SetupBackupSigner />);
      expect(screen.getByText(/To help keep your funds safe/)).toHaveClass(
        'ant-typography-secondary',
      );
    });

    it('puts the Web3Auth caption under the card, not inside it (row 210c)', () => {
      render(<SetupBackupSigner />);
      const card = screen.getByTestId('card');
      const caption = screen.getByTestId('web3auth-caption');
      expect(card).not.toContainElement(caption);
      expect(caption).toHaveAttribute('data-below-card', 'true');
      expect(screen.getByTestId('web3auth')).toHaveAttribute(
        'data-has-caption',
        'false',
      );
    });

    it('puts the manual caption under the card, not inside it (row 210c)', () => {
      mockIsWeb3AuthEnabled = false;
      render(<SetupBackupSigner />);
      expect(screen.getByTestId('card')).not.toContainElement(
        screen.getByTestId('manual-caption'),
      );
    });

    it('shows only the Web3Auth caption in the Web3Auth view (row 210c)', () => {
      render(<SetupBackupSigner />);
      expect(screen.getByTestId('web3auth-caption')).toBeInTheDocument();
      expect(screen.queryByTestId('manual-caption')).not.toBeInTheDocument();
    });

    it('shows only the manual caption in the manual view (row 210c)', () => {
      mockIsWeb3AuthEnabled = false;
      render(<SetupBackupSigner />);
      expect(screen.getByTestId('manual-caption')).toBeInTheDocument();
      expect(screen.queryByTestId('web3auth-caption')).not.toBeInTheDocument();
    });

    it('shows no caption while the Web3Auth status loads (row 210c)', () => {
      mockIsWeb3AuthStatusLoading = true;
      render(<SetupBackupSigner />);
      expect(screen.queryByTestId('web3auth-caption')).not.toBeInTheDocument();
      expect(screen.queryByTestId('manual-caption')).not.toBeInTheDocument();
    });

    it('clears the white box of the SetupCard around it (row 210c)', () => {
      render(
        <SetupCard>
          <SetupBackupSigner />
        </SetupCard>,
      );
      const layout = screen.getByTestId('card').parentElement!;
      const layoutClass = Array.from(layout.classList).find(
        (name) => !/^(sc|ant|css)-/.test(name),
      );
      const setupCardId = Array.from(layout.parentElement!.classList).find(
        (name) => name.startsWith('sc-'),
      );
      const css = Array.from(document.querySelectorAll('style'))
        .map((style) => style.textContent ?? '')
        .join('');
      expect(css).toContain(
        `.${setupCardId}:has(> .${layoutClass}){background:transparent;box-shadow:none;}`,
      );
    });
  });
});
