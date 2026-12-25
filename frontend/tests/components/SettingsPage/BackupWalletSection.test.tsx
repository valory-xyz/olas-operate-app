import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BackupWalletSection } from '../../../components/SettingsPage/BackupWallet';
import { BackupOwnerStatus } from '../../../types/BackupWallet';
import { copyToClipboard } from '../../../utils/copyToClipboard';
import { BACKUP_SIGNER_ADDRESS } from '../../helpers/factories';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

const mockGoto = jest.fn();
const mockOpenSync = jest.fn();
const mockCloseSync = jest.fn();
const mockOpenUpdatePassword = jest.fn();
const mockCloseUpdatePassword = jest.fn();

let mockBackupOwnerStatus: BackupOwnerStatus | undefined;
let mockIsUpdatePromptVisible = false;
let mockIsError = false;

jest.mock('../../../hooks', () => ({
  useElectronApi: () => ({ logEvent: jest.fn() }),
  useSettings: () => ({ goto: mockGoto }),
  useBackupOwnerStatus: () => ({
    backupOwnerStatus: mockBackupOwnerStatus,
    isError: mockIsError,
    refetch: jest.fn(),
  }),
  useBackupWalletUpdatePrompt: () => ({
    isUpdatePromptVisible: mockIsUpdatePromptVisible,
  }),
}));

// BackupWalletSection calls useBoolean three times per render, in this order:
// add-password, update-password, sync. Give each its own opener.
const mockOpenAddPassword = jest.fn();
let mockBooleanCall = 0;
jest.mock('usehooks-ts', () => ({
  useBoolean: (initial: boolean) => {
    const openers = [mockOpenAddPassword, mockOpenUpdatePassword, mockOpenSync];
    const closers = [jest.fn(), mockCloseUpdatePassword, mockCloseSync];
    const index = mockBooleanCall++ % 3;
    return {
      value: initial,
      setTrue: openers[index],
      setFalse: closers[index],
    };
  },
}));

jest.mock(
  '../../../components/SettingsPage/BackupWallet/SyncBackupWalletModal',
  () => ({
    SyncBackupWalletModal: () => null,
  }),
);

jest.mock(
  '../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow',
  () => ({
    UpdateBackupWalletPasswordModal: () => null,
  }),
);

jest.mock(
  '../../../components/SettingsPage/BackupWallet/AddBackupWalletFlow',
  () => ({
    AddBackupWalletPasswordModal: () => null,
    AddBackupWalletProvider: ({ children }: { children: React.ReactNode }) =>
      children,
  }),
);

jest.mock('../../../context/MessageProvider', () => ({
  useMessageApi: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock('../../../utils/copyToClipboard', () => ({
  copyToClipboard: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../components/ui', () => ({
  Alert: ({
    message,
    type,
    className,
  }: {
    message: React.ReactNode;
    type: string;
    showIcon?: boolean;
    className?: string;
  }) => (
    <div data-testid="alert" data-type={type} className={className}>
      {message}
    </div>
  ),
  CardSection: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="card-section">{children}</div>
  ),
  IconContainer: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeStatus = (
  overrides: Partial<BackupOwnerStatus> = {},
): BackupOwnerStatus => ({
  canonical_backup_owner: null,
  all_chains_synced: true,
  any_backup_missing: false,
  existing_backup_on_any_chain: false,
  chains: [],
  chains_without_safe: [],
  ...overrides,
});

const LINKED_ADDRESS = '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F';

const addressBox = () => screen.getByDisplayValue(LINKED_ADDRESS);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('BackupWalletSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBooleanCall = 0;
    mockBackupOwnerStatus = undefined;
    mockIsUpdatePromptVisible = false;
    mockIsError = false;
  });

  describe('loading state (no data)', () => {
    it('renders placeholder with dash when backupOwnerStatus is undefined', () => {
      mockBackupOwnerStatus = undefined;
      render(<BackupWalletSection />);
      expect(screen.getByText('Backup Wallet')).toBeInTheDocument();
      // mdash rendered
      expect(screen.queryByTestId('alert')).not.toBeInTheDocument();
      expect(screen.queryByText('Add Backup Wallet')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('shows Retry and no address box when loading failed', () => {
      mockIsError = true;
      render(<BackupWalletSection />);
      expect(screen.getByText('Failed to load. Retry')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('State A: no backup wallet', () => {
    it('renders warning alert with "Your funds are at risk!"', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: null,
        any_backup_missing: true,
      });
      render(<BackupWalletSection />);
      expect(screen.getByText('Backup Wallet')).toBeInTheDocument();
      expect(screen.getByText('No backup wallet added.')).toBeInTheDocument();
      expect(screen.getByTestId('alert')).toHaveAttribute(
        'data-type',
        'warning',
      );
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.getByText('Your funds are at risk!')).toHaveClass(
        'text-sm',
        'font-weight-500',
      );
      expect(screen.getByText('Add Backup Wallet')).toBeInTheDocument();
    });

    it('treats a stored value that is not an address as none linked', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0x1234',
        any_backup_missing: true,
      });
      render(<BackupWalletSection />);
      expect(screen.getByText('No backup wallet added.')).toBeInTheDocument();
      expect(screen.getByText('Add Backup Wallet')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('does not render Update or Sync buttons', () => {
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: null });
      render(<BackupWalletSection />);
      expect(
        screen.queryByText('Update Backup Wallet'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Sync Now')).not.toBeInTheDocument();
    });
  });

  describe('State B: backup set and in sync', () => {
    it('renders address and Update button', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
        all_chains_synced: true,
      });
      render(<BackupWalletSection />);
      expect(screen.getByText('Backup Wallet')).toBeInTheDocument();
      expect(addressBox()).toBeInTheDocument();
      expect(screen.getByText('Update Backup Wallet')).toBeInTheDocument();
    });

    it('does not render alert or Sync button', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
        all_chains_synced: true,
      });
      render(<BackupWalletSection />);
      expect(screen.queryByTestId('alert')).not.toBeInTheDocument();
      expect(screen.queryByText('Sync Now')).not.toBeInTheDocument();
    });
  });

  it('shows and copies the new address after the backup wallet is updated', async () => {
    mockBackupOwnerStatus = makeStatus({
      canonical_backup_owner: LINKED_ADDRESS,
    });
    const { rerender } = render(<BackupWalletSection />);
    expect(addressBox()).toBeInTheDocument();

    mockBackupOwnerStatus = makeStatus({
      canonical_backup_owner: BACKUP_SIGNER_ADDRESS,
    });
    rerender(<BackupWalletSection />);
    expect(screen.getByRole('textbox')).toHaveValue(BACKUP_SIGNER_ADDRESS);

    fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    await waitFor(() =>
      expect(copyToClipboard).toHaveBeenCalledWith(BACKUP_SIGNER_ADDRESS),
    );
  });

  describe('State C: backup set but out of sync', () => {
    it('renders address, out-of-sync alert with Sync Now, and Update button', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
        all_chains_synced: false,
        any_backup_missing: true,
      });
      render(<BackupWalletSection />);
      expect(screen.getByText('Backup Wallet')).toBeInTheDocument();
      expect(addressBox()).toBeInTheDocument();
      expect(screen.getByTestId('alert')).toHaveAttribute(
        'data-type',
        'warning',
      );
      expect(screen.getByText('Backup Wallet Out of Sync')).toBeInTheDocument();
      expect(screen.getByText('Sync Now')).toBeInTheDocument();
      expect(screen.getByText('Update Backup Wallet')).toBeInTheDocument();
    });

    it('does not render "Out of Sync" tag', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
        all_chains_synced: false,
      });
      render(<BackupWalletSection />);
      expect(screen.queryByText('Out of Sync')).not.toBeInTheDocument();
    });
  });

  describe('Update Recommended: Google/Apple backup to replace', () => {
    beforeEach(() => {
      mockIsUpdatePromptVisible = true;
    });

    it('renders the address and the recommendation warning with its copy', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
      });
      render(<BackupWalletSection />);
      expect(addressBox()).toBeInTheDocument();
      expect(screen.getByTestId('alert')).toHaveAttribute(
        'data-type',
        'warning',
      );
      expect(screen.getByText('Backup Wallet Update Recommended')).toHaveClass(
        'text-sm',
        'font-weight-500',
      );
      expect(
        screen.getByText(
          'We recommend a hardware wallet or a wallet with its own seed phrase as your backup, so you keep full control of recovery.',
        ),
      ).toBeInTheDocument();
      expect(screen.getAllByText('Update Backup Wallet')).toHaveLength(1);
    });

    it('opens the existing Update flow from the warning button', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
      });
      render(<BackupWalletSection />);
      fireEvent.click(screen.getByText('Update Backup Wallet'));
      expect(mockOpenUpdatePassword).toHaveBeenCalled();
      expect(mockOpenSync).not.toHaveBeenCalled();
    });

    it('is shown instead of the out-of-sync warning', () => {
      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
        all_chains_synced: false,
        any_backup_missing: true,
      });
      render(<BackupWalletSection />);
      expect(
        screen.getByText('Backup Wallet Update Recommended'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Backup Wallet Out of Sync'),
      ).not.toBeInTheDocument();
    });

    it('keeps "No backup wallet added" when there is no backup wallet', () => {
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: null });
      render(<BackupWalletSection />);
      expect(screen.getByText('No backup wallet added.')).toBeInTheDocument();
      expect(
        screen.queryByText('Backup Wallet Update Recommended'),
      ).not.toBeInTheDocument();
    });
  });

  it('wires "Sync Now" to the sync opener, not the update one', () => {
    mockBackupOwnerStatus = makeStatus({
      canonical_backup_owner: '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F',
      all_chains_synced: false,
      any_backup_missing: true,
    });
    render(<BackupWalletSection />);
    fireEvent.click(screen.getByText('Sync Now'));
    expect(mockOpenSync).toHaveBeenCalled();
    expect(mockOpenUpdatePassword).not.toHaveBeenCalled();
  });

  describe('look', () => {
    const address = '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F';
    const buttonOf = (label: string) =>
      screen.getByText(label).closest('button');

    it('sets "No backup wallet added." in small secondary text (rows 199a, 199b)', () => {
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: null });
      render(<BackupWalletSection />);
      expect(screen.getByText('No backup wallet added.')).toHaveClass(
        'text-sm',
        'text-neutral-secondary',
      );
    });

    it('puts 16 px above the warning alert: 12 px gap plus 4 px (row 199c)', () => {
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: null });
      const { unmount } = render(<BackupWalletSection />);
      expect(screen.getByTestId('alert')).toHaveClass('mt-4');
      unmount();

      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: address,
        all_chains_synced: false,
      });
      render(<BackupWalletSection />);
      expect(screen.getByTestId('alert')).toHaveClass('mt-4');
      expect(buttonOf('Update Backup Wallet')).not.toHaveClass('mt-4');
    });

    it('renders every button small (row 199d)', () => {
      mockIsError = true;
      const { unmount: unmountError } = render(<BackupWalletSection />);
      expect(buttonOf('Failed to load. Retry')).toHaveClass('ant-btn-sm');
      unmountError();

      mockIsError = false;
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: null });
      const { unmount: unmountA } = render(<BackupWalletSection />);
      expect(buttonOf('Add Backup Wallet')).toHaveClass('ant-btn-sm');
      unmountA();

      mockBackupOwnerStatus = makeStatus({
        canonical_backup_owner: address,
        all_chains_synced: false,
      });
      const { unmount: unmountC } = render(<BackupWalletSection />);
      expect(buttonOf('Sync Now')).toHaveClass('ant-btn-sm');
      expect(buttonOf('Update Backup Wallet')).toHaveClass('ant-btn-sm');
      unmountC();

      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: address });
      render(<BackupWalletSection />);
      expect(buttonOf('Update Backup Wallet')).toHaveClass('ant-btn-sm');
    });

    it.each([
      ['in sync', true],
      ['out of sync', false],
    ])(
      'fits the full address when %s: 14 px text, full-width column',
      (_, allChainsSynced) => {
        mockBackupOwnerStatus = makeStatus({
          canonical_backup_owner: address,
          all_chains_synced: allChainsSynced,
        });
        render(<BackupWalletSection />);
        const box = addressBox().closest('.ant-input-affix-wrapper');
        expect(box).toHaveClass('text-sm');
        expect(box?.parentElement).toHaveStyle({ flexGrow: 1 });
      },
    );

    it('puts 12 px between the address and the Update button: 6 px gap plus 6 px (row 199e)', () => {
      mockBackupOwnerStatus = makeStatus({ canonical_backup_owner: address });
      render(<BackupWalletSection />);
      expect(buttonOf('Update Backup Wallet')).toHaveClass('mt-6');
    });
  });
});
