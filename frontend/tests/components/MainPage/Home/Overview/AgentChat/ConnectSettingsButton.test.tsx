import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { ConnectSettingsButton } from '../../../../../../components/MainPage/Home/Overview/AgentChat/ConnectSettingsButton';
import { SHADOW } from '../../../../../../constants';
import { useConnectSettings } from '../../../../../../hooks';
import { ConnectSettingsResult } from '../../../../../../types/ConnectSession';

jest.mock('../../../../../../hooks', () => ({
  useConnectSettings: jest.fn(),
}));

const mockUseConnectSettings = useConnectSettings as jest.Mock;
const refetch = jest.fn();
const openProfile = jest.fn();

const renderButton = (
  query: { data?: ConnectSettingsResult; isFetching?: boolean } = {},
  isAgentReachable = true,
) => {
  mockUseConnectSettings.mockReturnValue({
    data: undefined,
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
} as const satisfies ConnectSettingsResult;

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

  it('opens the popover without an arrow, at radius 12 with the white rim (row 138i)', () => {
    renderButton({ data: SETTINGS });

    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    expect(screen.getByText('Minutes per run')).toBeInTheDocument();
    expect(document.querySelector('.ant-popover-arrow')).toBeNull();
    expect(document.querySelector('.ant-popover-inner')).toHaveStyle({
      borderRadius: '12px',
      boxShadow: SHADOW.POPOVER_EDGED,
    });
  });

  it('re-reads on opening only, not on closing', () => {
    renderButton({ data: SETTINGS });
    const trigger = screen.getByRole('button', { name: 'Agent settings' });

    fireEvent.click(trigger);
    fireEvent.click(trigger);

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('links to Profile, where both are changed, and closes', async () => {
    renderButton({ data: SETTINGS });
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));

    fireEvent.click(screen.getByRole('button', { name: 'Change in Profile' }));

    expect(openProfile).toHaveBeenCalled();
    // antd keeps a closed popover mounted, marked hidden.
    await waitFor(() =>
      expect(document.querySelector('.ant-popover')).toHaveClass(
        'ant-popover-hidden',
      ),
    );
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
    renderButton({ data: { reachable: true, ok: false } });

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

  it.each([
    ['until the first read answers', undefined],
    ['while it re-reads after a failed read', { reachable: false }],
  ] as const)('says the settings are loading %s', (_case, data) => {
    renderButton({ data, isFetching: true });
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
