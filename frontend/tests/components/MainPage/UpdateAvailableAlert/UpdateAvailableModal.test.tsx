import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';

// --- Import under test ---
import { UpdateAvailableModal } from '../../../../components/MainPage/UpdateAvailableAlert/UpdateAvailableModal';
import { DOWNLOAD_URL } from '../../../../constants/urls';

// --- Mocks ---

const mockUseAppStatus = jest.fn();
jest.mock(
  '../../../../components/MainPage/UpdateAvailableAlert/useAppStatus',
  () => ({ useAppStatus: (...args: unknown[]) => mockUseAppStatus(...args) }),
);

const mockStoreSet = jest.fn();
const mockDownloadUpdate = jest.fn();
const mockCancelDownload = jest.fn();
const mockQuitAndInstall = jest.fn();
const mockOnDownloadProgress = jest.fn();
const mockOnUpdateDownloaded = jest.fn();
const mockOnUpdateError = jest.fn();

jest.mock('../../../../hooks', () => ({
  useElectronApi: () => ({
    store: { set: mockStoreSet },
    autoUpdater: {
      downloadUpdate: mockDownloadUpdate,
      cancelDownload: mockCancelDownload,
      quitAndInstall: mockQuitAndInstall,
      onDownloadProgress: mockOnDownloadProgress,
      onUpdateDownloaded: mockOnUpdateDownloaded,
      onUpdateError: mockOnUpdateError,
    },
  }),
}));

jest.mock('next/image', () => {
  const MockImage = (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  );
  MockImage.displayName = 'MockImage';
  return { __esModule: true, default: MockImage };
});

jest.mock('../../../../utils/sanitizeHtml', () => ({
  sanitizeReleaseNotes: (html: string) => html,
}));

jest.mock('../../../../components/custom-icons', () => ({
  LoadingOutlined: () => <div data-testid="loading-icon" />,
  WarningOutlined: () => <div data-testid="warning-icon" />,
}));

// --- Helpers ---

const defaultAppStatusOutdated = {
  data: { isOutdated: true, latestTag: 'v2.0.0', releaseNotes: null },
  isFetched: true,
};

// --- Tests ---

describe('UpdateAvailableModal', () => {
  let windowOpenSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAppStatus.mockReturnValue(defaultAppStatusOutdated);
    mockDownloadUpdate.mockResolvedValue(undefined);
    mockQuitAndInstall.mockResolvedValue(undefined);
    windowOpenSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    // Default: all listeners return cleanup fns
    mockOnDownloadProgress.mockReturnValue(() => {});
    mockOnUpdateDownloaded.mockReturnValue(() => {});
    mockOnUpdateError.mockReturnValue(() => {});
  });

  afterEach(() => {
    windowOpenSpy.mockRestore();
  });

  describe('returns null when not open', () => {
    it('renders nothing when isOpen is false', () => {
      const { container } = render(
        <UpdateAvailableModal isOpen={false} onClose={() => {}} />,
      );
      expect(container.innerHTML).toBe('');
    });
  });

  describe('IPC listener registration and cleanup', () => {
    it('registers onDownloadProgress, onUpdateDownloaded, and onUpdateError listeners on mount', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      expect(mockOnDownloadProgress).toHaveBeenCalledTimes(1);
      expect(mockOnUpdateDownloaded).toHaveBeenCalledTimes(1);
      expect(mockOnUpdateError).toHaveBeenCalledTimes(1);
    });

    it('calls cleanup functions on unmount', () => {
      const cleanupProgress = jest.fn();
      const cleanupDownloaded = jest.fn();
      const cleanupError = jest.fn();
      mockOnDownloadProgress.mockReturnValue(cleanupProgress);
      mockOnUpdateDownloaded.mockReturnValue(cleanupDownloaded);
      mockOnUpdateError.mockReturnValue(cleanupError);

      const { unmount } = render(
        <UpdateAvailableModal isOpen={true} onClose={() => {}} />,
      );

      unmount();

      expect(cleanupProgress).toHaveBeenCalledTimes(1);
      expect(cleanupDownloaded).toHaveBeenCalledTimes(1);
      expect(cleanupError).toHaveBeenCalledTimes(1);
    });
  });

  describe('available state', () => {
    it('renders Update Available title', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(screen.getByText('Update Available')).toBeInTheDocument();
    });

    it('renders Pearl image', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(screen.getByAltText('Pearl')).toBeInTheDocument();
    });

    it('renders Update Later button', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(
        screen.getByRole('button', { name: 'Update Later' }),
      ).toBeInTheDocument();
    });

    it('renders Update & Relaunch button', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(
        screen.getByRole('button', { name: 'Update & Relaunch' }),
      ).toBeInTheDocument();
    });

    it('renders release notes accordion when releaseNotes is provided', () => {
      mockUseAppStatus.mockReturnValue({
        data: {
          isOutdated: true,
          latestTag: 'v2.0.0',
          releaseNotes: '## Changelog\n- New feature',
        },
        isFetched: true,
      });

      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      expect(
        screen.getByText("What's new in this version"),
      ).toBeInTheDocument();
    });

    const renderWithNotes = (releaseNotes: string) => {
      mockUseAppStatus.mockReturnValue({
        data: { isOutdated: true, latestTag: 'v2.0.0', releaseNotes },
        isFetched: true,
      });
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      return screen.getByRole('button', {
        name: "What's new in this version",
      });
    };

    it('sets the accordion header in the app font on a 20px line (rows 125a, 125b)', () => {
      const header = renderWithNotes('<p>Notes</p>');
      const style = getComputedStyle(header);
      expect(style.fontFamily).toBe('inherit');
      expect(style.lineHeight).toBe('20px');
    });

    it('draws the accordion chevron at 16px (row 125c)', () => {
      const header = renderWithNotes('<p>Notes</p>');
      expect(header.querySelector('svg')).toHaveAttribute('width', '16');
      fireEvent.click(header);
      expect(header.querySelector('svg')).toHaveAttribute('width', '16');
    });

    it('spaces release-note headings 4px from every block (row 125d)', () => {
      const header = renderWithNotes('<p>Intro</p><h2>Fixes</h2><p>Body</p>');
      fireEvent.click(header);
      const style = getComputedStyle(screen.getByText('Fixes'));
      expect(style.lineHeight).toBe('20px');
      expect(style.marginTop).toBe('0px');
      expect(style.marginBottom).toBe('4px');
    });

    it('does not render accordion when releaseNotes is null', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      expect(
        screen.queryByText("What's new in this version"),
      ).not.toBeInTheDocument();
    });
  });

  describe('Update Later button', () => {
    it('calls store.set with latestTag and onClose', () => {
      const mockOnClose = jest.fn();
      render(<UpdateAvailableModal isOpen={true} onClose={mockOnClose} />);

      fireEvent.click(screen.getByRole('button', { name: 'Update Later' }));

      expect(mockStoreSet).toHaveBeenCalledWith(
        'updateAvailableKnownVersion',
        'v2.0.0',
      );
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('Update & Relaunch button', () => {
    it('calls downloadUpdate and transitions to downloading state', async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      expect(mockDownloadUpdate).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Downloading Update')).toBeInTheDocument();
    });

    it('transitions to failed state when downloadUpdate rejects', async () => {
      mockDownloadUpdate.mockRejectedValue(new Error('IPC error'));

      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      expect(screen.getByText('Download Failed')).toBeInTheDocument();
    });
  });

  describe('downloading state', () => {
    it('renders Downloading Update title after clicking Update & Relaunch', async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      expect(screen.getByText('Downloading Update')).toBeInTheDocument();
    });

    it('renders cancel (close) button in downloading state', async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      // Downloading state shows the progress UI and an icon-only close button.
      // It is the only button in the dialog.
      expect(screen.getAllByRole('button')).toHaveLength(1);
    });

    it('clicking close calls cancelDownload and returns to available state', async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      await act(async () => {
        fireEvent.click(screen.getAllByRole('button')[0]);
      });

      expect(mockCancelDownload).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Update Available')).toBeInTheDocument();
    });

    it('calls quitAndInstall when onUpdateDownloaded fires', async () => {
      let capturedDownloadedCb: (() => void) | null = null;
      mockOnUpdateDownloaded.mockImplementation((cb: () => void) => {
        capturedDownloadedCb = cb;
        return () => {};
      });

      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      await act(async () => {
        capturedDownloadedCb?.();
      });

      expect(mockQuitAndInstall).toHaveBeenCalledTimes(1);
    });
  });

  describe('failed state', () => {
    const renderAndTriggerError = async () => {
      let capturedErrorCb: ((err: Error) => void) | null = null;
      mockOnUpdateError.mockImplementation((cb: (err: Error) => void) => {
        capturedErrorCb = cb;
        return () => {};
      });

      // Silence the console.error emitted by the component's error handler.
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });

      await act(async () => {
        capturedErrorCb?.(new Error('download failed'));
      });

      consoleErrorSpy.mockRestore();
    };

    it('transitions to failed state when onUpdateError fires', async () => {
      await renderAndTriggerError();

      expect(screen.getByText('Download Failed')).toBeInTheDocument();
    });

    it('renders Try Again button in failed state', async () => {
      await renderAndTriggerError();

      expect(
        screen.getByRole('button', { name: 'Try Again' }),
      ).toBeInTheDocument();
    });

    it('Try Again re-invokes downloadUpdate and returns to downloading state', async () => {
      await renderAndTriggerError();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      });

      expect(mockDownloadUpdate).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Downloading Update')).toBeInTheDocument();
    });

    it('stays in failed state when Try Again downloadUpdate rejects', async () => {
      await renderAndTriggerError();

      mockDownloadUpdate.mockRejectedValue(new Error('IPC error'));

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      });

      expect(screen.getByText('Download Failed')).toBeInTheDocument();
    });

    it('renders DOWNLOAD_URL fallback button in failed state', async () => {
      await renderAndTriggerError();

      fireEvent.click(
        screen.getByRole('button', { name: 'Download from pearl.you' }),
      );

      expect(windowOpenSpy).toHaveBeenCalledWith(DOWNLOAD_URL, '_blank');
    });
  });

  describe('modal styling', () => {
    const openDownloading = async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });
    };

    const openFailed = async () => {
      mockDownloadUpdate.mockRejectedValueOnce(new Error('boom'));
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      await openDownloading();
      consoleErrorSpy.mockRestore();
      expect(screen.getByText('Download Failed')).toBeInTheDocument();
    };

    const getCloseButtonLook = () => {
      const closeButton = screen.getAllByRole('button')[0];
      const icon = closeButton.querySelector('svg') as SVGElement;
      const style = getComputedStyle(closeButton);
      return {
        iconWidth: icon.getAttribute('width'),
        // tabler x; Phosphor's X draws no such path
        isTablerX: !!icon.querySelector('path[d="M18 6l-12 12"]'),
        color: style.color,
        padding: style.padding,
      };
    };
    const CLOSE_BUTTON_LOOK = {
      iconWidth: '16',
      isTablerX: true,
      color: 'rgb(0, 0, 0)',
      padding: '6px',
    };

    const getActionButtons = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>('.ant-modal .ant-btn'),
      ).map((button) => ({
        isLarge: button.classList.contains('ant-btn-lg'),
        background: button.style.background,
      }));

    it('draws a 16px black tabler close icon in Update Available (row 179a)', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(getCloseButtonLook()).toEqual(CLOSE_BUTTON_LOOK);
    });

    it('draws a 16px black tabler close icon while downloading (row 179a)', async () => {
      await openDownloading();
      expect(getCloseButtonLook()).toEqual(CLOSE_BUTTON_LOOK);
    });

    it('draws a 16px black tabler close icon after a failure (row 179a)', async () => {
      await openFailed();
      expect(getCloseButtonLook()).toEqual(CLOSE_BUTTON_LOOK);
    });

    it('sets the Downloading Update title at 18/28 (row 180a)', async () => {
      await openDownloading();
      expect(
        screen.getByText('Downloading Update').closest('.ant-typography'),
      ).toHaveStyle({
        fontSize: '18px',
        lineHeight: '28px',
      });
    });

    it('sets the Download Failed title at 18/28 (row 180a)', async () => {
      await openFailed();
      expect(
        screen.getByText('Download Failed').closest('.ant-typography'),
      ).toHaveStyle({
        fontSize: '18px',
        lineHeight: '28px',
      });
    });

    it('draws the progress track in the tertiary neutral fill (row 181a)', async () => {
      await openDownloading();
      const track = Array.from(
        document.querySelectorAll<HTMLElement>('.ant-modal-body div'),
      ).find((element) => getComputedStyle(element).height === '8px');
      expect(track).toBeDefined();
      expect(getComputedStyle(track!).backgroundColor).toBe(
        'rgb(223, 230, 236)',
      );
    });

    it('draws all three states 460px wide (row 182a)', async () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(document.querySelector('.ant-modal')).toHaveStyle({
        width: '460px',
      });
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Update & Relaunch' }),
        );
      });
      expect(document.querySelector('.ant-modal')).toHaveStyle({
        width: '460px',
      });
    });

    it('uses middle-size buttons without a pinned fill in Update Available (rows 183a, 183b)', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(getActionButtons()).toEqual([
        { isLarge: false, background: '' },
        { isLarge: false, background: '' },
      ]);
    });

    it('uses middle-size buttons without a pinned fill in Download Failed (rows 183a, 183b)', async () => {
      await openFailed();
      expect(document.querySelector('.ant-modal')).toHaveStyle({
        width: '460px',
      });
      expect(getActionButtons()).toEqual([
        { isLarge: false, background: '' },
        { isLarge: false, background: '' },
      ]);
    });

    it('keeps 12px between the Pearl icon and the title, 16px to the accordion (row 184a)', () => {
      mockUseAppStatus.mockReturnValue({
        data: {
          isOutdated: true,
          latestTag: 'v2.0.0',
          releaseNotes: '<p>Notes</p>',
        },
        isFetched: true,
      });
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      const iconGroup = screen.getByAltText('Pearl')
        .parentElement as HTMLElement;
      expect(iconGroup).toHaveStyle({ gap: '12px' });
      expect(iconGroup).toContainElement(screen.getByText('Update Available'));
      expect(iconGroup.parentElement).toHaveStyle({ gap: '16px' });
      expect(iconGroup.parentElement).toContainElement(
        screen.getByRole('button', { name: "What's new in this version" }),
      );
    });

    it('sets the description at 14/20 and the title on a 28px line (rows 184b, 184c)', () => {
      render(<UpdateAvailableModal isOpen={true} onClose={() => {}} />);
      expect(
        screen.getByText('An updated version of Pearl is available.'),
      ).toHaveClass('text-sm');
      expect(
        screen.getByText('Update Available').closest('.ant-typography'),
      ).toHaveStyle({
        fontSize: '18px',
        lineHeight: '28px',
      });
    });
  });
});
