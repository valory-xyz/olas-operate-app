import { EvmChainIdMap } from '../../constants/chains';
import { Address } from '../../types/Address';
import {
  BACKUP_SIGNER_STATUS,
  BACKUP_WALLET_LINK_CHECK,
  getBackupWalletLinkCheck,
  getSafeEligibility,
  getSafeEligibilityMessage,
} from '../../utils/safe';
import {
  BACKUP_SIGNER_ADDRESS,
  BACKUP_SIGNER_ADDRESS_2,
  DEFAULT_EOA_ADDRESS,
  makeMasterEoa,
  makeMasterSafe,
  makeMultisigOwners,
  SECOND_SAFE_ADDRESS,
} from '../helpers/factories';

const masterEoa = makeMasterEoa();

describe('getSafeEligibility', () => {
  const chainId = EvmChainIdMap.Base;

  it('returns loading status when masterSafes is undefined', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: undefined,
      masterSafesOwners: [],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Loading);
    expect(result.canProceed).toBe(false);
    expect(result.shouldCreateSafe).toBe(false);
  });

  it('returns loading status when masterSafesOwners is undefined', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(EvmChainIdMap.Gnosis)],
      masterSafesOwners: undefined,
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Loading);
    expect(result.canProceed).toBe(false);
  });

  it('returns HasSafe when safe already exists on selected chain', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(chainId)],
      masterSafesOwners: [],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.HasSafe);
    expect(result.canProceed).toBe(true);
    expect(result.shouldCreateSafe).toBe(false);
  });

  it('returns Ready with backupOwner when exactly one backup signer exists on another chain', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(EvmChainIdMap.Gnosis)],
      masterSafesOwners: [
        makeMultisigOwners(EvmChainIdMap.Gnosis, [
          DEFAULT_EOA_ADDRESS,
          BACKUP_SIGNER_ADDRESS,
        ]),
      ],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Ready);
    expect(result.canProceed).toBe(true);
    expect(result.shouldCreateSafe).toBe(true);
    expect(result).toMatchObject({ backupOwner: BACKUP_SIGNER_ADDRESS });
  });

  it('returns MissingBackupSigner when no backup signers exist', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(EvmChainIdMap.Gnosis)],
      masterSafesOwners: [
        makeMultisigOwners(EvmChainIdMap.Gnosis, [DEFAULT_EOA_ADDRESS]),
      ],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.MissingBackupSigner);
    expect(result.canProceed).toBe(false);
    expect(result.shouldCreateSafe).toBe(false);
  });

  it('returns MultipleBackupSigners when more than one backup signer exists', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(EvmChainIdMap.Gnosis)],
      masterSafesOwners: [
        makeMultisigOwners(EvmChainIdMap.Gnosis, [
          DEFAULT_EOA_ADDRESS,
          BACKUP_SIGNER_ADDRESS,
          BACKUP_SIGNER_ADDRESS_2,
        ]),
      ],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.MultipleBackupSigners);
    expect(result.canProceed).toBe(false);
    expect(result.shouldCreateSafe).toBe(false);
  });

  it('returns MissingBackupSigner when no safes exist on other chains', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [],
      masterSafesOwners: [],
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.MissingBackupSigner);
    expect(result.canProceed).toBe(false);
    expect(result.shouldCreateSafe).toBe(false);
  });

  const gnosisOwnedBy = (owners: Address[]) => ({
    chainId,
    masterSafes: [makeMasterSafe(EvmChainIdMap.Gnosis)],
    masterSafesOwners: [makeMultisigOwners(EvmChainIdMap.Gnosis, owners)],
    masterEoa,
    linkedBackupOwner: null,
  });

  it.each([
    ['one other on-chain owner', [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS]],
    ['no other on-chain owner', [DEFAULT_EOA_ADDRESS]],
    [
      'several other on-chain owners',
      [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS, BACKUP_SIGNER_ADDRESS_2],
    ],
  ])('creates the Safe with the linked wallet over %s', (_case, owners) => {
    const result = getSafeEligibility({
      ...gnosisOwnedBy(owners),
      linkedBackupOwner: BACKUP_SIGNER_ADDRESS_2,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Ready);
    expect(result.shouldCreateSafe).toBe(true);
    expect(result).toMatchObject({ backupOwner: BACKUP_SIGNER_ADDRESS_2 });
  });

  it('falls back to the on-chain owner with no linked wallet', () => {
    const result = getSafeEligibility({
      ...gnosisOwnedBy([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS]),
      linkedBackupOwner: null,
    });
    expect(result).toMatchObject({ backupOwner: BACKUP_SIGNER_ADDRESS });
  });

  it('creates no Safe on a chain that has one, even with a linked wallet', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: [makeMasterSafe(chainId)],
      masterSafesOwners: [makeMultisigOwners(chainId, [DEFAULT_EOA_ADDRESS])],
      masterEoa,
      linkedBackupOwner: BACKUP_SIGNER_ADDRESS_2,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.HasSafe);
    expect(result.shouldCreateSafe).toBe(false);
  });

  it('waits for the Safes to load before using a linked wallet', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: undefined,
      masterSafesOwners: undefined,
      masterEoa,
      linkedBackupOwner: BACKUP_SIGNER_ADDRESS_2,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Loading);
  });

  it('creates the first Safe with the linked wallet when there are no Safes', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: [],
      masterSafesOwners: undefined,
      masterEoa,
      linkedBackupOwner: BACKUP_SIGNER_ADDRESS_2,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Ready);
    expect(result).toMatchObject({ backupOwner: BACKUP_SIGNER_ADDRESS_2 });
  });

  it('asks for a backup wallet when there are no Safes and none is linked', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: [],
      masterSafesOwners: undefined,
      masterEoa,
      linkedBackupOwner: null,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.MissingBackupSigner);
  });

  it('waits for the linked wallet before choosing an on-chain owner', () => {
    const result = getSafeEligibility({
      ...gnosisOwnedBy([DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS]),
      linkedBackupOwner: undefined,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.Loading);
    expect(result.canProceed).toBe(false);
  });

  it.each([
    ['owners from other Safes', [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS]],
    ['no other owner', [DEFAULT_EOA_ADDRESS]],
  ])('reports an unreadable linked wallet over %s', (_case, owners) => {
    const result = getSafeEligibility({
      ...gnosisOwnedBy(owners as Address[]),
      linkedBackupOwner: undefined,
      linkedBackupOwnerReadFailed: true,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.LinkedWalletUnreadable);
    expect(result.canProceed).toBe(false);
    expect(result).not.toHaveProperty('backupOwner');
  });

  it('reports an existing Safe even when the linked wallet is unreadable', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: [makeMasterSafe(chainId)],
      masterSafesOwners: undefined,
      masterEoa,
      linkedBackupOwnerReadFailed: true,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.HasSafe);
  });

  it('reports an existing Safe while the linked wallet is still unknown', () => {
    const result = getSafeEligibility({
      chainId,
      masterSafes: [makeMasterSafe(chainId)],
      masterSafesOwners: undefined,
      masterEoa,
    });
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.HasSafe);
  });

  it('ignores owners from the selected chain when finding backup signers', () => {
    const result = getSafeEligibility({
      linkedBackupOwner: null,
      chainId,
      masterSafes: [makeMasterSafe(chainId)],
      masterSafesOwners: [
        makeMultisigOwners(chainId, [
          DEFAULT_EOA_ADDRESS,
          BACKUP_SIGNER_ADDRESS,
        ]),
      ],
      masterEoa,
    });
    // Safe exists on selected chain -> HasSafe
    expect(result.status).toBe(BACKUP_SIGNER_STATUS.HasSafe);
    expect(result.canProceed).toBe(true);
    expect(result.shouldCreateSafe).toBe(false);
  });
});

describe('getSafeEligibilityMessage', () => {
  it('asks to retry when the linked wallet could not be read', () => {
    expect(
      getSafeEligibilityMessage(BACKUP_SIGNER_STATUS.LinkedWalletUnreadable),
    ).toBe("Couldn't check your backup wallet. Please try again.");
  });

  it('returns missing backup signer message', () => {
    const msg = getSafeEligibilityMessage(
      BACKUP_SIGNER_STATUS.MissingBackupSigner,
    );
    expect(msg).toContain('backup signer is required');
  });

  it('returns multiple backup signers message', () => {
    const msg = getSafeEligibilityMessage(
      BACKUP_SIGNER_STATUS.MultipleBackupSigners,
    );
    expect(msg).toContain('same backup signer address');
  });

  it('returns loading message for Loading status', () => {
    const msg = getSafeEligibilityMessage(BACKUP_SIGNER_STATUS.Loading);
    expect(msg).toContain('still loading');
  });

  it('returns loading message for unknown status', () => {
    // @ts-expect-error Testing unknown status value
    const msg = getSafeEligibilityMessage('unknown');
    expect(msg).toContain('still loading');
  });
});

describe('getBackupWalletLinkCheck', () => {
  const gnosisSafe = makeMasterSafe(EvmChainIdMap.Gnosis);
  const baseSafe = makeMasterSafe(EvmChainIdMap.Base, SECOND_SAFE_ADDRESS);
  const check = (
    overrides: Partial<Parameters<typeof getBackupWalletLinkCheck>[0]>,
  ) =>
    getBackupWalletLinkCheck({
      address: BACKUP_SIGNER_ADDRESS,
      masterSafes: [gnosisSafe, baseSafe],
      masterSafesOwners: undefined,
      isWalletsError: false,
      isOwnersError: false,
      masterEoa,
      ...overrides,
    });

  it('allows linking with no Pearl Safe', () => {
    expect(check({ masterSafes: [] })).toBe(BACKUP_WALLET_LINK_CHECK.Allowed);
  });

  it('waits for the wallets, then for the owners', () => {
    expect(check({ masterSafes: undefined })).toBe(
      BACKUP_WALLET_LINK_CHECK.Loading,
    );
    expect(check({})).toBe(BACKUP_WALLET_LINK_CHECK.Loading);
  });

  it('reports unreadable owners', () => {
    expect(check({ isOwnersError: true })).toBe(BACKUP_WALLET_LINK_CHECK.Error);
  });

  it('reports unreadable wallets instead of waiting on them', () => {
    expect(check({ masterSafes: undefined, isWalletsError: true })).toBe(
      BACKUP_WALLET_LINK_CHECK.Error,
    );
  });

  it('decides from kept wallets when a later wallets read fails', () => {
    expect(check({ masterSafes: [], isWalletsError: true })).toBe(
      BACKUP_WALLET_LINK_CHECK.Allowed,
    );
  });

  it('decides from kept owners when a later owners read fails', () => {
    expect(
      check({
        isOwnersError: true,
        masterSafesOwners: [
          makeMultisigOwners(EvmChainIdMap.Gnosis, [
            DEFAULT_EOA_ADDRESS,
            BACKUP_SIGNER_ADDRESS,
          ]),
          makeMultisigOwners(
            EvmChainIdMap.Base,
            [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS],
            SECOND_SAFE_ADDRESS,
          ),
        ],
      }),
    ).toBe(BACKUP_WALLET_LINK_CHECK.Allowed);
  });

  it('allows linking when every Safe already has only that backup wallet, in any casing', () => {
    expect(
      check({
        masterSafesOwners: [
          makeMultisigOwners(EvmChainIdMap.Gnosis, [
            DEFAULT_EOA_ADDRESS,
            BACKUP_SIGNER_ADDRESS.toLowerCase() as typeof BACKUP_SIGNER_ADDRESS,
          ]),
          makeMultisigOwners(
            EvmChainIdMap.Base,
            [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS],
            SECOND_SAFE_ADDRESS,
          ),
        ],
      }),
    ).toBe(BACKUP_WALLET_LINK_CHECK.Allowed);
  });

  it.each([
    ['another backup wallet', [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS_2]],
    ['no backup wallet', [DEFAULT_EOA_ADDRESS]],
    [
      'a second backup wallet',
      [DEFAULT_EOA_ADDRESS, BACKUP_SIGNER_ADDRESS, BACKUP_SIGNER_ADDRESS_2],
    ],
  ])('refuses when a Safe has %s', (_, baseOwners) => {
    expect(
      check({
        masterSafesOwners: [
          makeMultisigOwners(EvmChainIdMap.Gnosis, [
            DEFAULT_EOA_ADDRESS,
            BACKUP_SIGNER_ADDRESS,
          ]),
          makeMultisigOwners(
            EvmChainIdMap.Base,
            baseOwners,
            SECOND_SAFE_ADDRESS,
          ),
        ],
      }),
    ).toBe(BACKUP_WALLET_LINK_CHECK.ChangesSafe);
  });

  it('refuses when a Safe has no owner data', () => {
    expect(
      check({
        masterSafesOwners: [
          makeMultisigOwners(EvmChainIdMap.Gnosis, [
            DEFAULT_EOA_ADDRESS,
            BACKUP_SIGNER_ADDRESS,
          ]),
        ],
      }),
    ).toBe(BACKUP_WALLET_LINK_CHECK.ChangesSafe);
  });
});
