import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

import { useConnectSettings } from '../../hooks/useConnectSettings';
import { resetLoggedErrors } from '../../utils/logOnce';
import { createTestQueryClient } from '../helpers/queryClient';

const mockGetSettings = jest.fn();
let connectApi: Record<string, unknown> | undefined;
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ connect: connectApi }),
}));

let serviceConfigId: string | undefined = 'sc-1';
jest.mock('../../hooks/useServices', () => ({
  useServices: () => ({
    selectedService: serviceConfigId
      ? { service_config_id: serviceConfigId }
      : undefined,
  }),
}));

const renderSettings = (
  isEnabled: boolean,
  queryClient: QueryClient = createTestQueryClient(),
) => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return renderHook(() => useConnectSettings(isEnabled), { wrapper });
};

describe('useConnectSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    serviceConfigId = 'sc-1';
    connectApi = { getSettings: (...a: unknown[]) => mockGetSettings(...a) };
    mockGetSettings.mockResolvedValue({
      reachable: true,
      ok: true,
      harness: 'codex_cli',
      minutesPerRun: 0,
    });
  });

  it('re-reads on every mount, even with a cached answer', async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    const first = renderSettings(true, queryClient);
    await waitFor(() =>
      expect(first.result.current.data).toMatchObject({ minutesPerRun: 0 }),
    );
    first.unmount();
    mockGetSettings.mockResolvedValue({
      reachable: true,
      ok: true,
      harness: 'codex_cli',
      minutesPerRun: 30,
    });

    const second = renderSettings(true, queryClient);

    await waitFor(() =>
      expect(second.result.current.data).toMatchObject({ minutesPerRun: 30 }),
    );
    expect(mockGetSettings).toHaveBeenCalledTimes(2);
  });

  it("reads Connect's settings through the Electron bridge", async () => {
    const { result } = renderSettings(true);

    await waitFor(() =>
      expect(result.current.data).toEqual({
        reachable: true,
        ok: true,
        harness: 'codex_cli',
        minutesPerRun: 0,
      }),
    );
  });

  it('drops values Pearl cannot use', async () => {
    mockGetSettings.mockResolvedValue({
      reachable: true,
      ok: true,
      harness: 'brand_new_tool',
      minutesPerRun: -1,
    });
    const { result } = renderSettings(true);

    await waitFor(() =>
      expect(result.current.data).toEqual({
        reachable: true,
        ok: true,
        harness: undefined,
        minutesPerRun: undefined,
      }),
    );
  });

  it('reads nothing while disabled or without a service', () => {
    renderSettings(false);
    serviceConfigId = undefined;
    renderSettings(true);

    expect(mockGetSettings).not.toHaveBeenCalled();
  });

  it("caches each instance's settings under its own key", async () => {
    const queryClient = createTestQueryClient();
    mockGetSettings
      .mockResolvedValueOnce({ reachable: true, ok: true, minutesPerRun: 5 })
      .mockResolvedValueOnce({ reachable: true, ok: true, minutesPerRun: 30 });

    const first = renderSettings(true, queryClient);
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    serviceConfigId = 'sc-2';
    const second = renderSettings(true, queryClient);
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));

    expect(queryClient.getQueryData(['connectSettings', 'sc-1'])).toMatchObject(
      { minutesPerRun: 5 },
    );
    expect(queryClient.getQueryData(['connectSettings', 'sc-2'])).toMatchObject(
      { minutesPerRun: 30 },
    );
  });

  describe('when the settings call rejects', () => {
    const logEvent = jest.fn();

    beforeEach(() => {
      resetLoggedErrors();
      jest.spyOn(console, 'error').mockImplementation(() => {});
      Object.assign(window, { electronAPI: { logEvent } });
    });

    afterEach(() => {
      jest.restoreAllMocks();
      Reflect.deleteProperty(window, 'electronAPI');
    });

    it('reads it as unreachable and logs it to electron.log once', async () => {
      mockGetSettings.mockRejectedValue(new Error('ipc'));
      const { result } = renderSettings(true);

      await waitFor(() =>
        expect(result.current.data).toEqual({ reachable: false }),
      );
      await act(async () => {
        await result.current.refetch();
      });

      expect(mockGetSettings).toHaveBeenCalledTimes(2);
      expect(logEvent).toHaveBeenCalledTimes(1);
      expect(logEvent).toHaveBeenCalledWith(
        'Connect settings IPC failed for sc-1: ipc',
      );
    });
  });

  it('reads as unreachable without the Electron bridge', async () => {
    connectApi = undefined;
    const { result } = renderSettings(true);

    await waitFor(() =>
      expect(result.current.data).toEqual({ reachable: false }),
    );
  });
});
