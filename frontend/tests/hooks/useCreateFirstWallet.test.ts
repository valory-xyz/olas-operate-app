import { renderHook } from '@testing-library/react';

import { SETUP_SCREEN } from '../../constants/setupScreen';
import { useCreateFirstWallet } from '../../hooks/useCreateFirstWallet';
import { WalletService } from '../../service/Wallet';

const mockGoto = jest.fn();
const mockSetPassword = jest.fn();
const mockSetUserLoggedIn = jest.fn();
const mockSetMnemonicExists = jest.fn();

jest.mock('../../hooks/useSetup', () => ({
  useSetup: () => ({ goto: mockGoto, setPassword: mockSetPassword }),
}));
jest.mock('../../hooks/usePageState', () => ({
  usePageState: () => ({ setUserLoggedIn: mockSetUserLoggedIn }),
}));
jest.mock('../../hooks/useMnemonicExists', () => ({
  useMnemonicExists: () => ({ setMnemonicExists: mockSetMnemonicExists }),
}));
jest.mock('../../service/Wallet', () => ({
  WalletService: { createEoa: jest.fn() },
}));

const mockLogToElectron = jest.fn();
jest.mock('../../utils/electronWindow', () => ({
  logToElectron: (message: string) => mockLogToElectron(message),
}));

describe('useCreateFirstWallet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (WalletService.createEoa as jest.Mock).mockResolvedValue({});
  });

  it('creates the wallet, then goes on to the backup wallet step', async () => {
    const { result } = renderHook(() => useCreateFirstWallet());
    await result.current('password');

    expect(WalletService.createEoa).toHaveBeenCalledTimes(1);
    expect(mockSetMnemonicExists).toHaveBeenCalledWith(true);
    expect(mockSetUserLoggedIn).toHaveBeenCalledTimes(1);
    expect(mockSetPassword).toHaveBeenCalledWith('password');
    expect(mockGoto).toHaveBeenCalledWith(SETUP_SCREEN.SetupBackupSigner);
  });

  it('logs why the wallet cannot be created, and stays where it is', async () => {
    (WalletService.createEoa as jest.Mock).mockRejectedValueOnce(
      new Error('Failed to create EOA'),
    );
    const { result } = renderHook(() => useCreateFirstWallet());

    await expect(result.current('password')).rejects.toThrow(
      'Failed to create EOA',
    );
    expect(mockLogToElectron).toHaveBeenCalledWith(
      'Wallet creation failed: Error: Failed to create EOA',
    );
    expect(mockSetMnemonicExists).not.toHaveBeenCalled();
    expect(mockSetPassword).not.toHaveBeenCalled();
    expect(mockSetUserLoggedIn).not.toHaveBeenCalled();
    expect(mockGoto).not.toHaveBeenCalled();
  });
});
