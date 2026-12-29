import { act, renderHook, waitFor } from '@testing-library/react';

import { useAutoOpenUpdateModal } from '../../../../components/MainPage/Sidebar/hooks/useAutoOpenUpdateModal';
import { useAppStatus } from '../../../../components/MainPage/UpdateAvailableAlert/useAppStatus';
import { useUpdateModalPending } from '../../../../hooks/useUpdateModalPending';
import { createQueryClientWrapper } from '../../../helpers/queryClient';

const LATEST_TAG = '1.16.0';
const mockStoreGet = jest.fn();
const mockElectronApi = { store: { get: mockStoreGet } };

jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../../../hooks', () => ({
  useElectronApi: () => mockElectronApi,
  useUpdateModalPending: jest.requireActual(
    '../../../../hooks/useUpdateModalPending',
  ).useUpdateModalPending,
}));
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/useAppStatus',
  () => ({ useAppStatus: jest.fn() }),
);

const setup = (appStatus: object) => {
  (useAppStatus as jest.Mock).mockReturnValue(appStatus);
  const wrapper = createQueryClientWrapper();
  const reader = renderHook(() => useUpdateModalPending(), { wrapper });
  const modal = renderHook(() => useAutoOpenUpdateModal(), { wrapper });
  return { modal, isPending: () => reader.result.current.isUpdateModalPending };
};

/** Leaves the dismissed-version lookup open until the returned function is called. */
const deferDismissedFor = () => {
  let resolveLookup: (tag?: string) => void = () => {};
  mockStoreGet.mockReturnValue(
    new Promise((resolve) => {
      resolveLookup = resolve;
    }),
  );
  return (tag?: string) => resolveLookup(tag);
};

const OUTDATED = {
  isFetched: true,
  data: { isOutdated: true, latestTag: LATEST_TAG },
};

describe('useAutoOpenUpdateModal', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is pending while it is about to open and while open, until closed', async () => {
    const resolveDismissedFor = deferDismissedFor();
    const { modal, isPending } = setup(OUTDATED);
    await waitFor(() => expect(isPending()).toBe(true));
    expect(modal.result.current.isOpen).toBe(false);

    await act(async () => resolveDismissedFor(undefined));
    expect(modal.result.current.isOpen).toBe(true);
    expect(isPending()).toBe(true);

    act(() => modal.result.current.close());
    await waitFor(() => expect(isPending()).toBe(false));
  });

  it('stops being pending when this version was already dismissed', async () => {
    const resolveDismissedFor = deferDismissedFor();
    const { modal, isPending } = setup(OUTDATED);
    await waitFor(() => expect(isPending()).toBe(true));

    await act(async () => resolveDismissedFor(LATEST_TAG));
    await waitFor(() => expect(isPending()).toBe(false));
    expect(modal.result.current.isOpen).toBe(false);
  });

  it('stops being pending when the dismissed version cannot be read', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockStoreGet.mockRejectedValue(new Error('store unavailable'));
    const { isPending } = setup(OUTDATED);
    await waitFor(() => expect(logError).toHaveBeenCalled());
    await waitFor(() => expect(isPending()).toBe(false));
    logError.mockRestore();
  });

  it.each([
    ['has not finished', { isFetched: false, data: undefined }],
    ['failed', { isFetched: true, isError: true, data: undefined }],
  ])('is not pending while the update check %s', (_, appStatus) => {
    const { isPending } = setup(appStatus);
    expect(isPending()).toBe(false);
    expect(mockStoreGet).not.toHaveBeenCalled();
  });

  it('is not pending once the sidebar is gone', async () => {
    mockStoreGet.mockResolvedValue(undefined);
    const { modal, isPending } = setup(OUTDATED);
    await waitFor(() => expect(modal.result.current.isOpen).toBe(true));
    modal.unmount();
    await waitFor(() => expect(isPending()).toBe(false));
  });
});
