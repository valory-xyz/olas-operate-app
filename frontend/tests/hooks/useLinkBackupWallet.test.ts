import { renderHook } from '@testing-library/react';

import { EvmChainIdMap } from '../../constants/chains';
import { useApplyBackupOwner } from '../../hooks/useApplyBackupOwner';
import { useLinkBackupWallet } from '../../hooks/useLinkBackupWallet';
import { useMultisigs } from '../../hooks/useMultisig';
import { useMasterWalletContext } from '../../hooks/useWallet';
import { BackupWalletError } from '../../service/BackupWalletService';
import { Address } from '../../types/Address';
import { BACKUP_WALLET_LINK_CHECK } from '../../utils/safe';
import {
  BACKUP_SIGNER_ADDRESS,
  BACKUP_SIGNER_ADDRESS_2,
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

const given = (
  owners: Address[] | null,
  {
    ownersError = false,
    walletsError = false,
    ownersErrorObject = null,
    walletsErrorObject = null,
  }: {
    ownersError?: boolean;
    walletsError?: boolean;
    ownersErrorObject?: Error | null;
    walletsErrorObject?: Error | null;
  } = {},
) => {
  (useApplyBackupOwner as jest.Mock).mockReturnValue({
    mutateAsync: mockApply,
  });
  (useMasterWalletContext as jest.Mock).mockReturnValue({
    masterSafes: walletsError
      ? undefined
      : owners || ownersError
        ? [makeMasterSafe(EvmChainIdMap.Gnosis)]
        : [],
    masterEoa: makeMasterEoa(),
    isError: walletsError,
    error: walletsErrorObject,
  });
  (useMultisigs as jest.Mock).mockReturnValue({
    masterSafesOwners: owners
      ? [makeMultisigOwners(EvmChainIdMap.Gnosis, owners)]
      : undefined,
    masterSafesOwnersIsError: ownersError,
    masterSafesOwnersError: ownersErrorObject,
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

  it.each([
    [
      'owners',
      { ownersError: true, ownersErrorObject: new Error('owners 500') },
      'owners 500',
    ],
    [
      'owners, with no error object',
      { ownersError: true },
      'Failed to read Safe owners',
    ],
    [
      'wallets',
      { walletsError: true, walletsErrorObject: new Error('wallets 500') },
      'Failed to read the wallets: wallets 500',
    ],
  ])(
    'reports an error, not a wait, when the %s read fails',
    (_, errors, reason) => {
      given(null, errors);
      const { result } = renderHook(() =>
        useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
      );
      expect(result.current.linkCheck).toBe(BACKUP_WALLET_LINK_CHECK.Error);
      expect(result.current.linkCheckErrorReason).toBe(reason);
    },
  );

  it('refuses to link unless the check allows it', async () => {
    given([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2]);
    const { result } = renderHook(() =>
      useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
    );

    expect(result.current.linkCheck).toBe(BACKUP_WALLET_LINK_CHECK.ChangesSafe);
    await expect(result.current.link('pw')).rejects.toThrow();
    expect(mockApply).not.toHaveBeenCalled();
  });

  it('has nothing to check without a wallet', () => {
    given(null);
    const { result } = renderHook(() => useLinkBackupWallet(undefined));
    expect(result.current.linkCheck).toBeNull();
  });
});
