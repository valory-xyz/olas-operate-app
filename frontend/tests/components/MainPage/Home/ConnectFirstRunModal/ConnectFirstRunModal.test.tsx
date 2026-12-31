import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { ConnectFirstRunModal } from '../../../../../components/MainPage/Home/ConnectFirstRunModal';
import { resetLoggedKeys } from '../../../../../utils/logOnce';
import { deferred } from '../../../../helpers/deferred';
import { createQueryClientWrapper } from '../../../../helpers/queryClient';

jest.mock('../../../../../components/ui', () => ({
  Modal: ({
    open,
    title,
    description,
    action,
    closable,
  }: {
    open: boolean;
    title?: string;
    description?: React.ReactNode;
    action?: React.ReactNode;
    closable?: boolean;
  }) =>
    open ? (
      <div data-testid="modal" data-closable={closable}>
        {title && <h5>{title}</h5>}
        {description && <span data-testid="description">{description}</span>}
        {action}
      </div>
    ) : null,
}));

const mockGetOsInfo = jest.fn();
const logEvent = jest.fn();
let electronApi: { getOsInfo?: jest.Mock };
jest.mock('../../../../../hooks/useElectronApi', () => ({
  useElectronApi: () => electronApi,
}));

const WITH_OCB =
  'Open the Agent Profile to choose your coding tool and start your first session. OCB CLI is designed to ask before each transaction that moves funds. Claude Code and Codex use their own permission settings.';
const WITHOUT_OCB =
  'Open the Agent Profile to choose your coding tool and start your first session. Claude Code and Codex use their own permission settings.';

/** Lets the query's answer reach the component, which React Query tells it a tick later. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe('ConnectFirstRunModal', () => {
  const mockOnOpenProfile = jest.fn();

  const renderModal = (open = true) =>
    render(
      <ConnectFirstRunModal open={open} onOpenProfile={mockOnOpenProfile} />,
      { wrapper: createQueryClientWrapper() },
    );

  beforeEach(() => {
    jest.resetAllMocks();
    resetLoggedKeys();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    Object.assign(window, { electronAPI: { logEvent } });
    electronApi = { getOsInfo: mockGetOsInfo };
    mockGetOsInfo.mockResolvedValue({ platform: 'darwin' });
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, 'electronAPI');
  });

  it('renders the title "Your agent is ready"', () => {
    renderModal();
    expect(screen.getByText('Your agent is ready')).toBeInTheDocument();
  });

  it.each(['darwin', 'linux'])('names OCB CLI on %s', async (platform) => {
    mockGetOsInfo.mockResolvedValue({ platform });
    renderModal();
    expect(await screen.findByText(WITH_OCB)).toBeInTheDocument();
  });

  it.each(['win32', ''])(
    'leaves OCB CLI out when the platform is "%s"',
    async (platform) => {
      mockGetOsInfo.mockResolvedValue({ platform });
      renderModal();
      await settle();
      expect(mockGetOsInfo).toHaveBeenCalled();
      expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    },
  );

  it('leaves OCB CLI out until the platform is known', async () => {
    const answer = deferred<{ platform: string }>();
    mockGetOsInfo.mockReturnValue(answer.promise);
    renderModal();
    await settle();
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    answer.resolve({ platform: 'darwin' });
    expect(await screen.findByText(WITH_OCB)).toBeInTheDocument();
  });

  it('reads the platform offline too', async () => {
    onlineManager.setOnline(false);
    renderModal();
    expect(await screen.findByText(WITH_OCB)).toBeInTheDocument();
  });

  it('leaves OCB CLI out, and logs why, when the platform cannot be read', async () => {
    mockGetOsInfo.mockRejectedValue(new Error('no handler'));
    renderModal();
    await settle();
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    expect(logEvent).toHaveBeenCalledWith(
      'Connect first run: could not read the OS: no handler',
    );
  });

  it('reads the platform again after failures, logged once', async () => {
    mockGetOsInfo
      .mockRejectedValueOnce(new Error('no handler'))
      .mockRejectedValueOnce(new Error('no handler'));
    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 1 } },
    });
    render(
      <QueryClientProvider client={client}>
        <ConnectFirstRunModal open onOpenProfile={mockOnOpenProfile} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(WITH_OCB)).toBeInTheDocument();
    expect(logEvent).toHaveBeenCalledTimes(1);
  });

  it('leaves OCB CLI out without the Electron bridge', async () => {
    electronApi = {};
    renderModal();
    await settle();
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('renders the "Open Agent Profile" button', () => {
    renderModal();
    expect(
      screen.getByRole('button', { name: /open agent profile/i }),
    ).toBeInTheDocument();
  });

  it('row 154a: Open Agent Profile is a middle-size button', () => {
    renderModal();
    expect(
      screen.getByRole('button', { name: /open agent profile/i }),
    ).not.toHaveClass('ant-btn-lg');
  });

  it('has no close button (closable is not set, defaulting to false)', () => {
    renderModal();
    const modal = screen.getByTestId('modal');
    // ConnectFirstRunModal does not pass closable — Modal defaults to false.
    expect(modal).not.toHaveAttribute('data-closable', 'true');
  });

  it('calls onOpenProfile when the CTA button is clicked', () => {
    renderModal();
    fireEvent.click(
      screen.getByRole('button', { name: /open agent profile/i }),
    );
    expect(mockOnOpenProfile).toHaveBeenCalledTimes(1);
  });

  it('does not render when open is false', () => {
    renderModal(false);
    expect(screen.queryByText('Your agent is ready')).not.toBeInTheDocument();
  });
});
