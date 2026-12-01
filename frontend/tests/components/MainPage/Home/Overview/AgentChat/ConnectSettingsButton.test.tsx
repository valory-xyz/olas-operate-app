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
  query: { data?: unknown; isError?: boolean } = {},
  isAgentReachable = true,
) => {
  mockUseConnectSettings.mockReturnValue({
    data: undefined,
    isError: false,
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
    renderButton({ data: SETTINGS }, false);

    expect(
      screen.getByRole('button', { name: 'Agent settings' }),
    ).toHaveTextContent('Claude Desktop');
    expect(mockUseConnectSettings).toHaveBeenCalledWith(false);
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
