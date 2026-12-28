import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AddressBox } from '../../../../components/SettingsPage/BackupWallet/AddressBox';
import { BACKUP_SIGNER_ADDRESS } from '../../../helpers/factories';
import {
  mockMessageError,
  mockMessageSuccess,
} from '../../../helpers/messageApiMock';

jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockLogEvent = jest.fn();
jest.mock('../../../../hooks', () => ({
  useElectronApi: () => ({ logEvent: mockLogEvent }),
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  '../../../../context/MessageProvider',
  () => require('../../../helpers/messageApiMock').messageProviderMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

const mockWriteText = jest.fn();

const clickCopy = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));

describe('AddressBox', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: mockWriteText },
      configurable: true,
    });
  });

  it('shows the exact address in a read-only field', () => {
    render(<AddressBox address={BACKUP_SIGNER_ADDRESS} />);

    const field = screen.getByRole('textbox');
    expect(field).toHaveValue(BACKUP_SIGNER_ADDRESS);
    expect(field).toHaveAttribute('readonly');
  });

  it('copies the exact address and confirms it', async () => {
    mockWriteText.mockResolvedValue(undefined);
    render(<AddressBox address={BACKUP_SIGNER_ADDRESS} />);

    clickCopy();

    await waitFor(() =>
      expect(mockMessageSuccess).toHaveBeenCalledWith('Address copied!'),
    );
    expect(mockWriteText).toHaveBeenCalledWith(BACKUP_SIGNER_ADDRESS);
    expect(mockMessageError).not.toHaveBeenCalled();
  });

  it('asks the user to copy manually and logs why when the copy fails', async () => {
    mockWriteText.mockRejectedValue(new Error('denied'));
    render(<AddressBox address={BACKUP_SIGNER_ADDRESS} />);

    clickCopy();

    await waitFor(() =>
      expect(mockMessageError).toHaveBeenCalledWith(
        "Couldn't copy the address. Please copy it manually.",
      ),
    );
    expect(mockMessageSuccess).not.toHaveBeenCalled();
    expect(mockLogEvent).toHaveBeenCalledWith(
      'Backup wallet address copy failed: denied',
    );
  });
});
