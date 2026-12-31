import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { ConnectFirstRunModal } from '../../../../../components/MainPage/Home/ConnectFirstRunModal';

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
let electronApi: { getOsInfo?: jest.Mock };
jest.mock('../../../../../hooks/useElectronApi', () => ({
  useElectronApi: () => electronApi,
}));

const WITH_OCB =
  'Open the Agent Profile to choose your coding tool and start your first session. OCB CLI is designed to ask before each transaction that moves funds. Claude Code and Codex use their own permission settings.';
const WITHOUT_OCB =
  'Open the Agent Profile to choose your coding tool and start your first session. Claude Code and Codex use their own permission settings.';

describe('ConnectFirstRunModal', () => {
  const mockOnOpenProfile = jest.fn();

  const renderModal = (open = true) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ConnectFirstRunModal open={open} onOpenProfile={mockOnOpenProfile} />
      </QueryClientProvider>,
    );

  beforeEach(() => {
    jest.resetAllMocks();
    electronApi = { getOsInfo: mockGetOsInfo };
    mockGetOsInfo.mockResolvedValue({ platform: 'darwin' });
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
      const answer = Promise.resolve({ platform });
      mockGetOsInfo.mockReturnValue(answer);
      renderModal();
      await waitFor(() => expect(mockGetOsInfo).toHaveBeenCalled());
      await act(async () => {
        await answer;
      });
      expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    },
  );

  it('leaves OCB CLI out until the platform is known', async () => {
    let answer: (os: { platform: string }) => void = () => {};
    mockGetOsInfo.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    renderModal();
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
    answer({ platform: 'darwin' });
    expect(await screen.findByText(WITH_OCB)).toBeInTheDocument();
  });

  it('leaves OCB CLI out when the platform cannot be read', async () => {
    const answer = Promise.reject(new Error('no handler'));
    mockGetOsInfo.mockReturnValue(answer);
    renderModal();
    await act(async () => {
      await answer.catch(() => undefined);
    });
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
  });

  it('leaves OCB CLI out without the Electron bridge', () => {
    electronApi = {};
    renderModal();
    expect(screen.getByText(WITHOUT_OCB)).toBeInTheDocument();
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
