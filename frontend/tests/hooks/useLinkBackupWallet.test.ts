import { renderHook } from '@testing-library/react';

import { EvmChainIdMap } from '../../constants/chains';
import { useApplyBackupOwner } from '../../hooks/useApplyBackupOwner';
import { useBackupOwnerStatus } from '../../hooks/useBackupOwnerStatus';
import {
  useBackupWalletLinkAction,
  useLinkBackupWallet,
} from '../../hooks/useLinkBackupWallet';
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
jest.mock('../../hooks/useBackupOwnerStatus', () => ({
  ...jest.requireActual('../../hooks/useBackupOwnerStatus'),
  useBackupOwnerStatus: jest.fn(),
}));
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
    walletsLoading = false,
    ownersLoading = false,
  }: {
    walletsLoading?: boolean;
    ownersLoading?: boolean;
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
    masterSafes:
      walletsError || walletsLoading
        ? undefined
        : owners || ownersError || ownersLoading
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
      expect(result.current).toMatchObject({
        linkCheck: BACKUP_WALLET_LINK_CHECK.Error,
        reason,
      });
    },
  );

  it.each([
    [
      BACKUP_WALLET_LINK_CHECK.ChangesSafe,
      () => given([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2]),
    ],
    [
      BACKUP_WALLET_LINK_CHECK.Loading,
      () => given(null, { walletsLoading: true }),
    ],
    [
      BACKUP_WALLET_LINK_CHECK.Loading,
      () => given(null, { ownersLoading: true }),
    ],
    [BACKUP_WALLET_LINK_CHECK.Error, () => given(null, { ownersError: true })],
    [BACKUP_WALLET_LINK_CHECK.Error, () => given(null, { walletsError: true })],
  ])('refuses to link while the check is %s', async (linkCheck, setUp) => {
    setUp();
    const { result } = renderHook(() =>
      useLinkBackupWallet(BACKUP_SIGNER_ADDRESS),
    );

    expect(result.current.linkCheck).toBe(linkCheck);
    await expect(result.current.link('pw')).rejects.toThrow();
    expect(mockApply).not.toHaveBeenCalled();
  });

  it('has nothing to check without a wallet', () => {
    given(null);
    const { result } = renderHook(() => useLinkBackupWallet(undefined));
    expect(result.current.linkCheck).toBeNull();
  });
});

describe('useBackupWalletLinkAction', () => {
  const givenStatus = (
    canonical: string | null | undefined,
    { isError = false }: { isError?: boolean } = {},
  ) =>
    (useBackupOwnerStatus as jest.Mock).mockReturnValue({
      backupOwnerStatus:
        canonical === undefined
          ? undefined
          : { canonical_backup_owner: canonical },
      isError,
      error: isError ? new Error('HTTP 500') : null,
      refetch: jest.fn(),
    });
  const actionFor = (address?: typeof BACKUP_SIGNER_ADDRESS) =>
    renderHook(() => useBackupWalletLinkAction(address)).result.current
      .linkAction;

  beforeEach(() => {
    jest.clearAllMocks();
    given(null);
  });

  it('proceeds with no address to link, whatever the status', () => {
    givenStatus(undefined, { isError: true });
    expect(actionFor(undefined)).toEqual({ action: 'proceed' });
  });

  it('reports a status read that never succeeded', () => {
    givenStatus(undefined, { isError: true });
    expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({
      action: 'unreadable',
      reason: 'Failed to read the linked backup wallet: HTTP 500',
    });
  });

  it('waits while the status is unknown', () => {
    givenStatus(undefined);
    expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({ action: 'pending' });
  });

  it.each([
    ['loaded', {}],
    ['kept after a failed refetch', { isError: true }],
  ])('proceeds once a wallet is linked (status %s)', (_, opts) => {
    givenStatus(BACKUP_SIGNER_ADDRESS_2, opts);
    expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({ action: 'proceed' });
  });

  it.each([
    ['fails', () => given(null, { ownersError: true })],
    [
      'would change a Safe',
      () => given([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2]),
    ],
  ])(
    'proceeds once a wallet is linked, even when the link check %s',
    (_, setUp) => {
      setUp();
      givenStatus(BACKUP_SIGNER_ADDRESS_2);
      expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({ action: 'proceed' });
    },
  );

  it.each([
    ['needsPassword', () => given(null)],
    [
      'changesSafe',
      () => given([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2]),
    ],
    ['pending', () => given(null, { walletsLoading: true })],
  ])('maps the link check to %s when nothing is linked', (action, setUp) => {
    setUp();
    givenStatus(null);
    expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({ action });
  });

  it('treats a stored value that is not an address as nothing linked', () => {
    givenStatus('0x1234');
    const { linkAction, replaceAction } = renderHook(() =>
      useBackupWalletLinkAction(BACKUP_SIGNER_ADDRESS),
    ).result.current;
    expect(linkAction).toEqual({ action: 'needsPassword' });
    expect(replaceAction).toEqual({ action: 'pickAnother' });
  });

  describe('replaceAction', () => {
    const replaceFor = (address?: typeof BACKUP_SIGNER_ADDRESS) =>
      renderHook(() => useBackupWalletLinkAction(address)).result.current
        .replaceAction;

    it.each([
      ['with a wallet', BACKUP_SIGNER_ADDRESS],
      ['with none', undefined],
    ])('proceeds once another wallet is linked (run %s)', (_, address) => {
      givenStatus(BACKUP_SIGNER_ADDRESS_2);
      expect(replaceFor(address)).toEqual({ action: 'proceed' });
    });

    it('picks another while the linked wallet is the run wallet, in any case', () => {
      givenStatus(BACKUP_SIGNER_ADDRESS.toLowerCase());
      expect(replaceFor(BACKUP_SIGNER_ADDRESS)).toEqual({
        action: 'pickAnother',
      });
    });

    it.each([
      ['with a wallet', BACKUP_SIGNER_ADDRESS],
      ['with none', undefined],
    ])('picks another with nothing linked (run %s)', (_, address) => {
      givenStatus(null);
      expect(replaceFor(address)).toEqual({ action: 'pickAnother' });
    });

    it('waits while the status is unknown', () => {
      givenStatus(undefined);
      expect(replaceFor(undefined)).toEqual({ action: 'pending' });
    });

    it('reports a status read that never succeeded', () => {
      givenStatus(undefined, { isError: true });
      expect(replaceFor(BACKUP_SIGNER_ADDRESS)).toEqual({
        action: 'unreadable',
        reason: 'Failed to read the linked backup wallet: HTTP 500',
      });
    });
  });

  it('reports why the link check failed', () => {
    given(null, {
      ownersError: true,
      ownersErrorObject: new Error('owners 500'),
    });
    givenStatus(null);
    expect(actionFor(BACKUP_SIGNER_ADDRESS)).toEqual({
      action: 'unreadable',
      reason: 'owners 500',
    });
  });
});
