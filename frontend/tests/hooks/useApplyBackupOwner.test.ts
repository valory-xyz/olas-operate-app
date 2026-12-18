import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { createElement, PropsWithChildren } from 'react';

import { REACT_QUERY_KEYS } from '../../constants/reactQueryKeys';
import { useApplyBackupOwner } from '../../hooks/useApplyBackupOwner';
import { BackupWalletService } from '../../service/BackupWalletService';
import { BackupOwnerStatus } from '../../types';
import { PasswordAttemptsError } from '../../utils/error';
import {
  BACKUP_SIGNER_ADDRESS,
  BACKUP_SIGNER_ADDRESS_2,
} from '../helpers/factories';

jest.mock('../../service/BackupWalletService', () => ({
  BackupWalletService: { applyBackupOwner: jest.fn() },
}));

const mockApply = BackupWalletService.applyBackupOwner as jest.Mock;
const KEY = REACT_QUERY_KEYS.BACKUP_OWNER_STATUS_KEY;

const cachedStatus = {
  canonical_backup_owner: BACKUP_SIGNER_ADDRESS,
} as BackupOwnerStatus;

const setup = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(KEY, cachedStatus);
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = renderHook(() => useApplyBackupOwner(), { wrapper });
  return { queryClient, result };
};

describe('useApplyBackupOwner', () => {
  beforeEach(() => mockApply.mockReset());

  it('caches the newly linked wallet as soon as the link succeeds', async () => {
    mockApply.mockResolvedValue({
      canonical_backup_owner: BACKUP_SIGNER_ADDRESS_2,
      results: [],
      all_succeeded: true,
    });
    const { queryClient, result } = setup();

    await act(() =>
      result.current.mutateAsync({ backup_owner: BACKUP_SIGNER_ADDRESS_2 }),
    );

    expect(
      queryClient.getQueryData<BackupOwnerStatus>(KEY)?.canonical_backup_owner,
    ).toBe(BACKUP_SIGNER_ADDRESS_2);
  });

  it('drops the cached wallet when a link fails, as it may have half-applied', async () => {
    mockApply.mockRejectedValue(new Error('partial failure'));
    const { queryClient, result } = setup();

    await act(() =>
      result.current
        .mutateAsync({ backup_owner: BACKUP_SIGNER_ADDRESS_2 })
        .catch(() => undefined),
    );

    expect(queryClient.getQueryData(KEY)).toBeUndefined();
    expect(
      queryClient.getQueryData(REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY),
    ).toBeUndefined();
  });

  it('records a refused password try so every prompt shows the wait', async () => {
    mockApply.mockRejectedValue(new PasswordAttemptsError('locked', null));
    const { queryClient, result } = setup();

    await act(() =>
      result.current
        .mutateAsync({ backup_owner: BACKUP_SIGNER_ADDRESS_2, password: 'pw' })
        .catch(() => undefined),
    );

    expect(
      queryClient.getQueryData(REACT_QUERY_KEYS.PASSWORD_LIMITER_KEY),
    ).toEqual({ state: 'locked', retry_after: null, refused: true });
    expect(queryClient.getQueryData(KEY)).toBeUndefined();
  });
});
