import { fireEvent, render, screen } from '@testing-library/react';

import { ConnectSessionAlert } from '../../../../../../components/MainPage/Home/Overview/AgentInfo/ConnectSessionAlert';
import { CLAUDE_CODE_CLI_INSTALL_URL } from '../../../../../../constants';
import { useConnectSession } from '../../../../../../hooks';
import { OCB_CANNOT_RUN_MESSAGES } from '../../../../../helpers/factories';

jest.mock('../../../../../../hooks', () => ({
  useConnectSession: jest.fn(),
}));

const mockUseConnectSession = useConnectSession as jest.Mock;

const setup = (over: Record<string, unknown> = {}) => {
  mockUseConnectSession.mockReturnValue({
    showAlert: true,
    showStartInfo: false,
    showRunningInfo: false,
    errorKind: 'launch-failed',
    isLaunching: false,
    retry: jest.fn(),
    dismiss: jest.fn(),
    ...over,
  });
  return render(<ConnectSessionAlert />);
};

describe('ConnectSessionAlert', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders nothing when there is no alert to show', () => {
    const { container } = setup({ showAlert: false });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the start-agent info alert when the agent is idle', () => {
    setup({ showAlert: false, showStartInfo: true });
    expect(
      screen.getByText(
        /Start agent to initiate a Claude Code session with Connect capabilities/i,
      ),
    ).toBeInTheDocument();
  });

  it('renders nothing while the agent runs without an error (strip owns the notice)', () => {
    const { container } = setup({
      showAlert: false,
      showRunningInfo: true,
      errorKind: null,
    });
    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByText(/Start a new session from the agent profile/i),
    ).not.toBeInTheDocument();
  });

  it('renders nothing while running with a dismissed launch error (strip owns the notice)', () => {
    const { container } = setup({
      showAlert: false,
      showRunningInfo: true,
      errorKind: 'launch-failed',
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('prefers the start-agent info alert over error states while idle', () => {
    setup({ showStartInfo: true, errorKind: 'launch-failed' });
    expect(
      screen.getByText(
        /Start agent to initiate a Claude Code session with Connect capabilities/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/couldn't launch Claude Code session/i),
    ).not.toBeInTheDocument();
  });

  it('renders the "Claude isn\'t installed" state with a download link', () => {
    setup({ errorKind: 'not-installed' });
    expect(
      screen.getByText(/Claude isn't installed on this machine/i),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /download claude/i });
    // Wiring only: this compares the href against the constant that rendered
    // it, so it catches a dropped href but never a wrong destination. The
    // value itself is pinned in tests/constants/urls.test.ts.
    expect(link).toHaveAttribute('href', CLAUDE_CODE_CLI_INSTALL_URL);
  });

  it('shows the "Claude isn\'t installed" title as its own medium-weight block (rows 71b, 71c)', () => {
    setup({ errorKind: 'not-installed' });
    const title = screen.getByText("Claude isn't installed on this machine.");
    expect(title).toHaveClass('text-sm', 'font-weight-500');
    expect(title.nextElementSibling).toHaveTextContent(
      /^Connect works with the Claude Code CLI/,
    );
  });

  it('falls back to the CLI-first description when the server sent no message', () => {
    setup({ errorKind: 'not-installed' });
    expect(
      screen.getByText(/Connect works with the Claude Code CLI or Codex/i),
    ).toBeInTheDocument();
  });

  it("shows the server's message instead of the fallback description", () => {
    setup({
      errorKind: 'not-installed',
      errorMessage: 'Could not open claude_code_cli - is it installed?',
    });
    expect(
      screen.getByText(/Could not open claude_code_cli - is it installed\?/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Connect works with the Claude Code CLI or Codex/i),
    ).not.toBeInTheDocument();
  });

  it('renders the "couldn\'t launch" state and retries on click', () => {
    const retry = jest.fn();
    setup({ errorKind: 'launch-failed', retry });
    expect(
      screen.getByText(/couldn't launch Claude Code session/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ocb-install-failed', "Pearl couldn't set up OCB on this machine."],
    ['ocb-install-pending', 'OCB is still being set up. Retry in a minute.'],
    ['ocb-launch-failed', "Pearl couldn't launch an OCB session."],
  ])(
    'renders the %s alert with Retry, no download and no Claude',
    (errorKind, copy) => {
      const retry = jest.fn();
      setup({ errorKind, retry, errorMessage: 'uv download failed' });
      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(screen.queryByText(/uv download failed/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /download/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Claude/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /retry/i }));
      expect(retry).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [
      'Connect said',
      'cursor_cli could not start: no display',
      'cursor_cli could not start: no display',
    ],
    [
      'Connect said nothing',
      undefined,
      "Pearl couldn't open your coding tool.",
    ],
  ])(
    "shows the unknown-tool alert in Connect's words when %s",
    (_case, errorMessage, shown) => {
      setup({ errorKind: 'unknown-tool-failed', errorMessage });
      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /retry/i }),
      ).toBeInTheDocument();
    },
  );

  it.each(OCB_CANNOT_RUN_MESSAGES)(
    'shows "%s" with Retry and no download',
    (errorMessage) => {
      const retry = jest.fn();
      setup({ errorKind: 'launch-failed', errorMessage, retry });
      expect(screen.getByText(errorMessage)).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /download/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Claude/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /retry/i }));
      expect(retry).toHaveBeenCalledTimes(1);
    },
  );

  it('calls dismiss when the alert is closed', () => {
    const dismiss = jest.fn();
    const { container } = setup({ errorKind: 'launch-failed', dismiss });
    const closeIcon = container.querySelector('.ant-alert-close-icon');
    expect(closeIcon).not.toBeNull();
    fireEvent.click(closeIcon as Element);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
