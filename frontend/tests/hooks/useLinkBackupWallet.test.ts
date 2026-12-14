import { renderHook } from '@testing-library/react';

import { EvmChainIdMap } from '../../constants/chains';
import { useApplyBackupOwner } from '../../hooks/useApplyBackupOwner';
import { useLinkBackupWallet } from '../../hooks/useLinkBackupWallet';
import { useMultisigs } from '../../hooks/useMultisig';
import { useMasterWalletContext } from '../../hooks/useWallet';
import { BackupWalletError } from '../../service/BackupWalletService';
import { BACKUP_WALLET_LINK_CHECK } from '../../utils/safe';
import {
  BACKUP_SIGNER_ADDRESS,
  DEFAULT_EOA_ADDRESS,
  makeMasterEoa,
  makeMasterSafe,
  makeMultisigOwners,
} from '../helpers/factories';

jest.mock('../../hooks/useApplyBackupOwner', () => ({
  useApplyBackupOwner: jest.fn(),
}));
jest.mock('../../hooks/useMultisig', () => ({ useMultisigs: jest.fn() }));
jest.mock('../../hooks/useWallet', () => ({
  useMasterWalletContext: jest.fn(),
}));

const mockApply = jest.fn();

const given = (owners: string[] | null) => {
  (useApplyBackupOwner as jest.Mock).mockReturnValue({
    mutateAsync: mockApply,
  });
  (useMasterWalletContext as jest.Mock).mockReturnValue({
    masterSafes: owners ? [makeMasterSafe(EvmChainIdMap.Gnosis)] : [],
    masterEoa: makeMasterEoa(),
  });
  (useMultisigs as jest.Mock).mockReturnValue({
    masterSafesOwners: owners
      ? [makeMultisigOwners(EvmChainIdMap.Gnosis, owners as never)]
      : undefined,
    masterSafesOwnersIsError: false,
  });
};

describe('useLinkBackupWallet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApply.mockResolvedValue({});
  });

  it('links the checksummed wallet with the password', async () => {
    given(null);
    const { result } = renderHook(() =>
      useLinkBackupWallet(
        BACKUP_SIGNER_ADDRESS.toLowerCase() as typeof BACKUP_SIGNER_ADDRESS,
      ),
    );

    expect(result.current.linkCheck).toBe(BACKUP_WALLET_LINK_CHECK.Allowed);
    await result.current.link('pw');
    expect(mockApply).toHaveBeenCalledWith({
      backup_owner: BACKUP_SIGNER_ADDRESS,
      password: 'pw',
    });
  });

  it('allows linking when every safe already has the wallet', () => {
    given([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS]);
    const { result } = renderHook(() =>
      useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
    );
    expect(result.current.linkCheck).toBe(BACKUP_WALLET_LINK_CHECK.Allowed);
  });

  it('treats an already linked wallet as linked', async () => {
    given(null);
    mockApply.mockRejectedValue(
      new BackupWalletError('Wallet Already Linked', 'ALREADY_LINKED'),
    );
    const { result } = renderHook(() =>
      useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
    );

    await expect(result.current.link('pw')).resolves.toBeUndefined();
  });

  it('rethrows any other failure', async () => {
    given(null);
    mockApply.mockRejectedValue(
      new BackupWalletError(
        'The backup wallet address is not valid.',
        'NETWORK_ERROR',
      ),
    );
    const { result } = renderHook(() =>
      useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
    );

    await expect(result.current.link('pw')).rejects.toThrow('not valid');
  });

  it('has nothing to check without a wallet', () => {
    given(null);
    const { result } = renderHook(() => useLinkBackupWallet(undefined));
    expect(result.current.linkCheck).toBeNull();
  });
});
