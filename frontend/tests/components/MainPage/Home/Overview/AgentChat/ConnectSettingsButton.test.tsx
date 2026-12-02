import { fireEvent, render, screen } from '@testing-library/react';

import { ConnectSettingsButton } from '../../../../../../components/MainPage/Home/Overview/AgentChat/ConnectSettingsButton';
import { useConnectSettings } from '../../../../../../hooks';

jest.mock('../../../../../../hooks', () => ({
  useConnectSettings: jest.fn(),
}));

const mockUseConnectSettings = useConnectSettings as jest.Mock;
const refetch = jest.fn();
const openProfile = jest.fn();

const renderButton = (
  query: { data?: unknown; isLoading?: boolean; isFetching?: boolean } = {},
  isAgentReachable = true,
) => {
  mockUseConnectSettings.mockReturnValue({
    data: undefined,
    isLoading: false,
    isFetching: false,
    refetch,
    ...query,
  });
  return render(
    <ConnectSettingsButton
      isAgentReachable={isAgentReachable}
      openProfile={openProfile}
    />,
  );
};

const SETTINGS = {
  reachable: true,
  ok: true,
  harness: 'claude_code_desktop',
  minutesPerRun: 15,
};

describe('ConnectSettingsButton', () => {
  beforeEach(() => jest.clearAllMocks());

  it('names the coding tool and reads settings only while the agent answers', () => {
    renderButton({ data: SETTINGS });

    expect(
      screen.getByRole('button', { name: 'Agent settings' }),
    ).toHaveTextContent('Claude Desktop');
    expect(mockUseConnectSettings).toHaveBeenCalledWith(true);
  });

  it('opens a read-only popover with both settings and re-reads them', () => {
    renderButton({ data: SETTINGS });

    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('Minutes per run')).toBeInTheDocument();
    expect(screen.getByText('15 min')).toBeInTheDocument();
    expect(screen.getByText('Coding tool')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  it('links to Profile, where both are changed', () => {
    renderButton({ data: SETTINGS });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    fireEvent.click(screen.getByRole('button', { name: 'Change in Profile' }));

    expect(openProfile).toHaveBeenCalled();
  });

  it('hides minutes per run for an older Connect that does not report it', () => {
    renderButton({ data: { ...SETTINGS, minutesPerRun: undefined } });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.queryByText('Minutes per run')).not.toBeInTheDocument();
    expect(screen.getByText('Coding tool')).toBeInTheDocument();
  });

  it('shows minutes per run when the coding tool is one Pearl cannot name', () => {
    renderButton({ data: { ...SETTINGS, harness: undefined } });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('15 min')).toBeInTheDocument();
    expect(screen.queryByText('Coding tool')).not.toBeInTheDocument();
  });

  it('shows only the Profile link for a read with nothing to show', () => {
    renderButton({
      data: { ...SETTINGS, harness: undefined, minutesPerRun: undefined },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('Change in Profile')).toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't load the settings."),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Loading the settings...'),
    ).not.toBeInTheDocument();
  });

  it('shows 0 minutes as a value, not as missing', () => {
    renderButton({ data: { ...SETTINGS, minutesPerRun: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('0 min')).toBeInTheDocument();
  });

  it('shows no values from a read that was not ok', () => {
    renderButton({ data: { ...SETTINGS, ok: false } });

    expect(
      screen.getByRole('button', { name: 'Agent settings' }),
    ).not.toHaveTextContent('Claude Desktop');
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));
    expect(screen.queryByText('Minutes per run')).not.toBeInTheDocument();
    expect(screen.getByText("Couldn't load the settings.")).toBeInTheDocument();
  });

  it('shows the message once a read settled with nothing', () => {
    renderButton({ data: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText("Couldn't load the settings.")).toBeInTheDocument();
  });

  // React Query: `isLoading` only before the first answer, `isFetching` on every read.
  it.each([
    ['until the first read answers', undefined, true],
    ['while it re-reads after a failed read', { reachable: false }, false],
  ])('says the settings are loading %s', (_case, data, isLoading) => {
    renderButton({ data, isLoading, isFetching: true });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('Loading the settings...')).toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't load the settings."),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['nothing was read', false],
    ['a read is still loading', true],
  ])(
    'says the settings are unavailable, reading nothing, while the agent is unreachable and %s',
    (_case, isFetching) => {
      renderButton({ data: undefined, isFetching }, false);
      fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

      expect(
        screen.getByText("Couldn't load the settings."),
      ).toBeInTheDocument();
      expect(mockUseConnectSettings).toHaveBeenCalledWith(false);
    },
  );

  it('ignores an earlier read and does not re-read while the agent is unreachable', () => {
    renderButton({ data: SETTINGS }, false);
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.queryByText('15 min')).not.toBeInTheDocument();
    expect(screen.getByText("Couldn't load the settings.")).toBeInTheDocument();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('shows the Profile link without values when settings fail to load', () => {
    renderButton({ data: { reachable: false } });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText("Couldn't load the settings.")).toBeInTheDocument();
    expect(screen.queryByText('Minutes per run')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change in Profile' }),
    ).toBeInTheDocument();
  });
});
