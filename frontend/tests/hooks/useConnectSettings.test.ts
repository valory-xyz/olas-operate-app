import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

import { useConnectSettings } from '../../hooks/useConnectSettings';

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

const renderSettings = (isEnabled: boolean) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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

  it('reads nothing while disabled or without a service', () => {
    renderSettings(false);
    serviceConfigId = undefined;
    renderSettings(true);

    expect(mockGetSettings).not.toHaveBeenCalled();
  });

  it('reads as unreachable without the Electron bridge', async () => {
    connectApi = undefined;
    const { result } = renderSettings(true);

    await waitFor(() =>
      expect(result.current.data).toEqual({ reachable: false }),
    );
  });
});
