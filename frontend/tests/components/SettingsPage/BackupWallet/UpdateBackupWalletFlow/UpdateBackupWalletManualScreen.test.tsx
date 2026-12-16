import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { UpdateBackupWalletManualScreen } from '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletManualScreen';
import { SettingsScreenMap } from '../../../../../constants/screen';
import { expectRequiredMarkAfter } from '../../../../helpers/formLabel';
import {
  boxShadowsOf,
  CARD_LARGE_SHADOW,
} from '../../../../helpers/styledRules';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockGoto = jest.fn();
const mockSetNewAddress = jest.fn();
const mockSetSameAddressError = jest.fn();

let mockSameAddressError = false;
let mockCurrentAddress: string | null = null;
let mockScreen: string = 'UpdateBackupWalletManual';
const mockResetFlow = jest.fn();

jest.mock('../../../../../hooks', () => ({
  useSettings: () => ({ goto: mockGoto, screen: mockScreen }),
  useBackupOwnerStatus: () => ({
    backupOwnerStatus: {
      canonical_backup_owner: mockCurrentAddress,
      all_chains_synced: true,
      any_backup_missing: false,
      chains: [],
      chains_without_safe: [],
    },
  }),
}));

jest.mock(
  '../../../../../components/SettingsPage/BackupWallet/UpdateBackupWalletFlow/UpdateBackupWalletContext',
  () => ({
    useUpdateBackupWallet: () => ({
      setNewAddress: mockSetNewAddress,
      sameAddressError: mockSameAddressError,
      setSameAddressError: mockSetSameAddressError,
      resetFlow: mockResetFlow,
    }),
  }),
);

jest.mock('../../../../../components/ui', () => ({
  Alert: jest.requireActual('../../../../helpers/alertMock').alertMock,
  BackButton: (props: { onPrev: () => void }) => (
    <button type="button" data-testid="back" onClick={props.onPrev}>
      Back
    </button>
  ),
  cardStyles: {},
  ElevatedCard: jest.requireActual('../../../../../components/ui/ElevatedCard')
    .ElevatedCard,
  FormLabel: jest.requireActual(
    '../../../../../components/ui/Typography/FormLabel',
  ).FormLabel,
  RequiredMark: jest.requireActual('../../../../../components/ui/RequiredMark')
    .RequiredMark,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const VALID = '0xaa72b201fC49E0837648D5C8a89FceD3EAb1364F';
const DIFFERENT = '0x1234567890abcdef1234567890abcdef12345678';

const fillAndSubmit = (address: string) => {
  fireEvent.change(screen.getByPlaceholderText('0x...'), {
    target: { value: address },
  });
  fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('UpdateBackupWalletManualScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSameAddressError = false;
    mockCurrentAddress = null;
    mockScreen = SettingsScreenMap.UpdateBackupWalletManual;
  });

  it('renders form with Continue button', () => {
    render(<UpdateBackupWalletManualScreen />);
    expect(
      screen.getByText('Provide Existing Backup Wallet'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Continue/i }),
    ).toBeInTheDocument();
  });

  it('Continue button is disabled when address input is empty', () => {
    render(<UpdateBackupWalletManualScreen />);
    const button = screen.getByRole('button', { name: /Continue/i });

    expect(button).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('0x...'), {
      target: { value: '0x123' },
    });
    expect(button).not.toBeDisabled();
  });

  it('Back button navigates to update method screen', () => {
    render(<UpdateBackupWalletManualScreen />);
    fireEvent.click(screen.getByTestId('back'));
    expect(mockGoto).toHaveBeenCalledWith(
      SettingsScreenMap.UpdateBackupWalletMethod,
    );
  });

  it('Back button leaves the flow when shown in place of the method screen', () => {
    // Settings shows this screen in place of the method screen (Web3Auth off).
    render(<UpdateBackupWalletManualScreen standsInForMethod />);
    fireEvent.click(screen.getByTestId('back'));
    expect(mockGoto).toHaveBeenCalledWith(SettingsScreenMap.Main);
    expect(mockResetFlow).toHaveBeenCalled();
  });

  it('rejects invalid address', async () => {
    render(<UpdateBackupWalletManualScreen />);
    fillAndSubmit('xyz');
    await waitFor(() =>
      expect(
        screen.getByText('Please input a valid backup wallet address!'),
      ).toBeInTheDocument(),
    );
    expect(mockSetNewAddress).not.toHaveBeenCalled();
  });

  it('rejects same-as-current address', async () => {
    mockCurrentAddress = VALID;
    render(<UpdateBackupWalletManualScreen />);
    fillAndSubmit(VALID);
    await waitFor(() =>
      expect(mockSetSameAddressError).toHaveBeenCalledWith(true),
    );
    expect(mockSetNewAddress).not.toHaveBeenCalled();
    expect(mockGoto).not.toHaveBeenCalled();
  });

  it('accepts different address and navigates to confirm', async () => {
    mockCurrentAddress = VALID;
    render(<UpdateBackupWalletManualScreen />);
    fillAndSubmit(DIFFERENT);
    await waitFor(() => expect(mockSetNewAddress).toHaveBeenCalled());
    expect(mockGoto).toHaveBeenCalledWith(
      SettingsScreenMap.UpdateBackupWalletConfirm,
    );
    expect(mockSetSameAddressError).toHaveBeenCalledWith(false);
  });

  it('renders Wallet Already Linked alert when sameAddressError is true', () => {
    mockSameAddressError = true;
    render(<UpdateBackupWalletManualScreen />);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-type', 'error');
    expect(screen.getByText('Wallet Already Linked')).toBeInTheDocument();
  });

  it('gives the Wallet Already Linked alert the wide padding of a titled alert (row 44)', () => {
    mockSameAddressError = true;
    render(<UpdateBackupWalletManualScreen />);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-wide', 'true');
  });

  it('sets the screen title as a level-3 heading (row 46k)', () => {
    render(<UpdateBackupWalletManualScreen />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'Provide Existing Backup Wallet',
      }),
    ).toBeInTheDocument();
  });

  it('sets the label as a form label with the asterisk after it (row 61e)', () => {
    render(<UpdateBackupWalletManualScreen />);
    expect(screen.getByText('Enter Backup Wallet Address')).toHaveClass(
      'text-neutral-secondary',
      'text-sm',
    );
    expectRequiredMarkAfter('Enter Backup Wallet Address');
  });

  it('gives the card the large card shadow (row 31a)', () => {
    const { container } = render(<UpdateBackupWalletManualScreen />);

    const card = container.querySelector('.ant-card') as HTMLElement;
    expect(boxShadowsOf(card)).toContain(CARD_LARGE_SHADOW);
  });
});
