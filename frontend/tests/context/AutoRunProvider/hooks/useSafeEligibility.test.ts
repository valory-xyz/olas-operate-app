import { renderHook } from '@testing-library/react';
import { act } from 'react';

import { AGENT_CONFIG } from '../../../../config/agents';
import { AgentMap } from '../../../../constants/agent';
import {
  EvmChainIdMap,
  MiddlewareChainMap,
} from '../../../../constants/chains';
import { useSafeEligibility } from '../../../../context/AutoRunProvider/hooks/useSafeEligibility';
import { useMasterWalletContext } from '../../../../hooks';
import { useMultisigs } from '../../../../hooks/useMultisig';
import { WalletService } from '../../../../service/Wallet';
import { SafeEligibilityError } from '../../../../utils/error';
import {
  BACKUP_SIGNER_STATUS,
  getSafeEligibility,
} from '../../../../utils/safe';
import {
  BACKUP_SIGNER_ADDRESS,
  DEFAULT_EOA_ADDRESS,
  DEFAULT_SAFE_ADDRESS,
  makeAutoRunAgentMeta,
  makeMasterEoa,
  makeMasterSafe,
} from '../../../helpers/factories';

jest.mock('../../../../hooks', () => ({
  useMasterWalletContext: jest.fn(),
}));
jest.mock('../../../../hooks/useMultisig', () => ({
  useMultisigs: jest.fn(),
}));
let mockLinkedBackupOwner: string | null = null;
let mockIsBackupOwnerStatusError = false;
jest.mock('../../../../hooks/useBackupOwnerStatus', () => {
  const actual = jest.requireActual('../../../../hooks/useBackupOwnerStatus');
  return {
    ...actual,
    useLinkedBackupOwnerRead: () =>
      actual.getLinkedBackupOwnerRead(
        { canonical_backup_owner: mockLinkedBackupOwner },
        {
          isError: mockIsBackupOwnerStatusError,
        },
      ),
  };
});
jest.mock('../../../../utils/safe', () => ({
  ...jest.requireActual('../../../../utils/safe'),
  getSafeEligibility: jest.fn(),
}));
jest.mock('../../../../service/Wallet', () => ({
  WalletService: { createSafe: jest.fn() },
}));

const mockUseMasterWalletContext =
  useMasterWalletContext as jest.MockedFunction<typeof useMasterWalletContext>;
const mockUseMultisigs = useMultisigs as jest.MockedFunction<
  typeof useMultisigs
>;
const mockGetSafeEligibility = getSafeEligibility as jest.MockedFunction<
  typeof getSafeEligibility
>;
const mockCreateSafe = WalletService.createSafe as jest.Mock;

const defaultMasterEoa = makeMasterEoa(DEFAULT_EOA_ADDRESS);
const gnosisSafe = makeMasterSafe(EvmChainIdMap.Gnosis, DEFAULT_SAFE_ADDRESS);

describe('useSafeEligibility', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLinkedBackupOwner = null;
    mockIsBackupOwnerStatusError = false;
    mockUseMasterWalletContext.mockReturnValue({
      masterSafes: [gnosisSafe],
      masterEoa: defaultMasterEoa,
    } as unknown as ReturnType<typeof useMasterWalletContext>);
    mockUseMultisigs.mockReturnValue({
      masterSafesOwners: [],
    } as unknown as ReturnType<typeof useMultisigs>);
  });

  describe('canCreateSafeForChain', () => {
    it.each<{
      name: string;
      eligibility: ReturnType<typeof getSafeEligibility>;
      expected: object;
    }>([
      {
        name: 'returns ok=true when HasSafe',
        eligibility: {
          status: BACKUP_SIGNER_STATUS.HasSafe,
          canProceed: true,
          shouldCreateSafe: false,
        },
        expected: { ok: true, isLoading: false },
      },
      {
        name: 'returns ok=true when Ready',
        eligibility: {
          status: BACKUP_SIGNER_STATUS.Ready,
          canProceed: true,
          shouldCreateSafe: true,
          backupOwner: BACKUP_SIGNER_ADDRESS,
        },
        expected: { ok: true, isLoading: false },
      },
      {
        name: 'returns ok=false when MissingBackupSigner',
        eligibility: {
          status: BACKUP_SIGNER_STATUS.MissingBackupSigner,
          canProceed: false,
          shouldCreateSafe: false,
        },
        expected: {
          ok: false,
          isLoading: false,
          reason: 'Backup signer required',
        },
      },
      {
        name: 'returns ok=false when MultipleBackupSigners',
        eligibility: {
          status: BACKUP_SIGNER_STATUS.MultipleBackupSigners,
          canProceed: false,
          shouldCreateSafe: false,
        },
        expected: { ok: false, reason: 'Multiple backup signers detected' },
      },
      {
        name: 'returns isLoading=true when Loading',
        eligibility: {
          status: BACKUP_SIGNER_STATUS.Loading,
          canProceed: false,
          shouldCreateSafe: false,
        },
        expected: { ok: false, isLoading: true, reason: 'Safe data loading' },
      },
    ])('$name', ({ eligibility, expected }) => {
      mockGetSafeEligibility.mockReturnValue(eligibility);
      const { result } = renderHook(() => useSafeEligibility());
      const actual = result.current.canCreateSafeForChain(EvmChainIdMap.Gnosis);
      expect(actual).toEqual(expect.objectContaining(expected));
    });
  });

  describe('createSafeIfNeeded', () => {
    const traderConfig = AGENT_CONFIG[AgentMap.PredictTrader];
    const meta = makeAutoRunAgentMeta(
      AgentMap.PredictTrader,
      AGENT_CONFIG[AgentMap.PredictTrader],
    );

    it('does nothing when safe already exists (HasSafe)', async () => {
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.HasSafe,
        canProceed: true,
        shouldCreateSafe: false,
      });
      const { result } = renderHook(() => useSafeEligibility());
      await act(async () => {
        await result.current.createSafeIfNeeded(meta);
      });
      expect(mockCreateSafe).not.toHaveBeenCalled();
    });

    it('calls WalletService.createSafe when Ready', async () => {
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.Ready,
        canProceed: true,
        shouldCreateSafe: true,
        backupOwner: BACKUP_SIGNER_ADDRESS,
      });
      mockCreateSafe.mockResolvedValue(undefined);
      const { result } = renderHook(() => useSafeEligibility());
      await act(async () => {
        await result.current.createSafeIfNeeded(meta);
      });
      expect(mockCreateSafe).toHaveBeenCalledWith(
        traderConfig.middlewareHomeChainId,
        BACKUP_SIGNER_ADDRESS,
      );
    });

    it('checks and creates the safe on the chain of a Polygon Connect instance', async () => {
      const connectConfig = AGENT_CONFIG[AgentMap.Connect];
      const polygonConnectMeta = {
        ...makeAutoRunAgentMeta(AgentMap.Connect, connectConfig),
        chainId: EvmChainIdMap.Polygon,
      };
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.Ready,
        canProceed: true,
        shouldCreateSafe: true,
        backupOwner: BACKUP_SIGNER_ADDRESS,
      });
      mockCreateSafe.mockResolvedValue(undefined);
      const { result } = renderHook(() => useSafeEligibility());
      await act(async () => {
        await result.current.createSafeIfNeeded(polygonConnectMeta);
      });
      expect(mockGetSafeEligibility).toHaveBeenCalledWith(
        expect.objectContaining({ chainId: EvmChainIdMap.Polygon }),
      );
      expect(mockCreateSafe).toHaveBeenCalledWith(
        MiddlewareChainMap.POLYGON,
        BACKUP_SIGNER_ADDRESS,
      );
    });

    it('decides with the linked backup wallet', async () => {
      mockLinkedBackupOwner = BACKUP_SIGNER_ADDRESS;
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.HasSafe,
        canProceed: true,
        shouldCreateSafe: false,
      });
      const { result } = renderHook(() => useSafeEligibility());
      result.current.canCreateSafeForChain(EvmChainIdMap.Gnosis);
      await act(async () => {
        await result.current.createSafeIfNeeded(meta);
      });
      const inputs = mockGetSafeEligibility.mock.calls.map(
        ([input]) => input.linkedBackupOwner,
      );
      expect(inputs).toEqual([BACKUP_SIGNER_ADDRESS, BACKUP_SIGNER_ADDRESS]);
    });

    it('uses the linked wallet read after the first render', async () => {
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.HasSafe,
        canProceed: true,
        shouldCreateSafe: false,
      });
      const { result, rerender } = renderHook(() => useSafeEligibility());
      mockLinkedBackupOwner = BACKUP_SIGNER_ADDRESS;
      rerender();

      result.current.canCreateSafeForChain(EvmChainIdMap.Gnosis);
      expect(mockGetSafeEligibility).toHaveBeenLastCalledWith(
        expect.objectContaining({ linkedBackupOwner: BACKUP_SIGNER_ADDRESS }),
      );
      await act(async () => {
        await result.current.createSafeIfNeeded(meta);
      });
      expect(mockGetSafeEligibility).toHaveBeenLastCalledWith(
        expect.objectContaining({ linkedBackupOwner: BACKUP_SIGNER_ADDRESS }),
      );
    });

    it('reports a failed linked-wallet read as a retryable check failure', () => {
      mockLinkedBackupOwner = BACKUP_SIGNER_ADDRESS;
      mockIsBackupOwnerStatusError = true;
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.LinkedWalletUnreadable,
        canProceed: false,
        shouldCreateSafe: false,
      });
      const { result } = renderHook(() => useSafeEligibility());

      expect(result.current.canCreateSafeForChain(EvmChainIdMap.Base)).toEqual({
        ok: false,
        reason: 'Backup wallet check failed',
        isLoading: true,
      });
      expect(mockGetSafeEligibility).toHaveBeenLastCalledWith(
        expect.objectContaining({
          linkedBackupOwner: undefined,
          linkedBackupOwnerReadFailed: true,
        }),
      );
    });

    it('decides a new Safe with the linked wallet the read hook gives', () => {
      mockLinkedBackupOwner = BACKUP_SIGNER_ADDRESS;
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.Ready,
        canProceed: true,
        shouldCreateSafe: true,
        backupOwner: BACKUP_SIGNER_ADDRESS,
      });
      const { result } = renderHook(() => useSafeEligibility());
      result.current.canCreateSafeForChain(EvmChainIdMap.Gnosis);
      expect(mockGetSafeEligibility).toHaveBeenLastCalledWith(
        expect.objectContaining({ linkedBackupOwner: BACKUP_SIGNER_ADDRESS }),
      );
    });

    it('throws when canProceed is false', async () => {
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.MissingBackupSigner,
        canProceed: false,
        shouldCreateSafe: false,
      });
      const { result } = renderHook(() => useSafeEligibility());
      await expect(
        act(async () => {
          await result.current.createSafeIfNeeded(meta);
        }),
      ).rejects.toThrow(
        `Safe eligibility failed: ${BACKUP_SIGNER_STATUS.MissingBackupSigner}`,
      );
    });

    it('throws the typed error Auto-Run skips a turn on for an unreadable linked wallet', async () => {
      mockGetSafeEligibility.mockReturnValue({
        status: BACKUP_SIGNER_STATUS.LinkedWalletUnreadable,
        canProceed: false,
        shouldCreateSafe: false,
      });
      const { result } = renderHook(() => useSafeEligibility());
      const attempt = result.current.createSafeIfNeeded(meta);

      await expect(attempt).rejects.toBeInstanceOf(SafeEligibilityError);
      await expect(attempt).rejects.toMatchObject({
        status: BACKUP_SIGNER_STATUS.LinkedWalletUnreadable,
      });
      expect(mockCreateSafe).not.toHaveBeenCalled();
    });
  });
});
