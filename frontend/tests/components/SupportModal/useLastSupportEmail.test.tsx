import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';

import ErrorBoundary from '../../../components/ErrorBoundary';
import { SupportModal } from '../../../components/SupportModal/SupportModal';
import { SupportService } from '../../../service/Support';
import { deferred } from '../../helpers/deferred';

// These cases run the form with antd's real Form, whose touched state decides the fill.

const mockUseElectronApi = jest.fn();
jest.mock('../../../hooks', () => ({
  useElectronApi: () => mockUseElectronApi(),
}));

jest.mock('../../../service/Support', () => ({
  SupportService: { createTicket: jest.fn() },
}));

const mockUploadFiles = jest.fn();
jest.mock('../../../components/SupportModal/useUploadSupportFiles', () => ({
  useUploadSupportFiles: () => ({ uploadFiles: mockUploadFiles }),
}));

jest.mock('../../../components/SupportModal/FileUpload', () => ({
  FileUploadWithList: ({ uploadedFiles }: { uploadedFiles: unknown[] }) => (
    <div data-testid="attachments">{uploadedFiles.length}</div>
  ),
}));

jest.mock('../../../components/custom-icons', () => ({
  SuccessOutlined: () => null,
  WarningOutlined: () => null,
}));

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../components/ui', () => ({
  FormLabel: ({ children }: { children: React.ReactNode }) => children,
  Modal: ({
    title,
    open,
    action,
    onCancel,
  }: {
    title: string;
    open: boolean;
    action: React.ReactNode;
    onCancel: () => void;
  }) =>
    open ? (
      <div>
        <h1>{title}</h1>
        {action}
        <button onClick={onCancel}>Close modal</button>
      </div>
    ) : null,
  RequiredMark: undefined,
}));

const SAVED_EMAIL = 'saved@example.com';
const NEW_EMAIL = 'new@example.com';

const mockStoreGet = jest.fn();
const mockStoreSet = jest.fn();
const mockCleanupSupportLogs = jest.fn();
const mockLogEvent = jest.fn();
const mockCreateTicket = SupportService.createTicket as jest.Mock;

const flush = () => act(async () => {});

const emailField = () => screen.getByLabelText<HTMLInputElement>('Your email');
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const modal = (open: boolean) => (
  <SupportModal open={open} onClose={jest.fn()} />
);

const openForm = async () => {
  const view = render(modal(true));
  await flush();
  return {
    rerender: () => view.rerender(modal(true)),
    close: async () => {
      fireEvent.click(screen.getByText('Close modal'));
      view.rerender(modal(false));
      await flush();
    },
    reopen: async () => {
      view.rerender(modal(true));
      await flush();
    },
  };
};

const submit = async (email?: string) => {
  if (email !== undefined) type('Your email', email);
  type('Subject', 'A subject');
  type('Describe the issue in detail', 'A description');
  await act(async () => {
    fireEvent.click(screen.getByText('Submit Issue'));
  });
};

describe('Contact Support last-used email', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    Object.assign(window, { electronAPI: { logEvent: mockLogEvent } });

    let saved: unknown = '';
    mockStoreGet.mockImplementation(async () => saved);
    mockStoreSet.mockImplementation(async (_key: string, value: unknown) => {
      saved = value;
    });
    // A new `store` object per call, as ElectronApiProvider builds one per render.
    mockUseElectronApi.mockImplementation(() => ({
      store: { get: mockStoreGet, set: mockStoreSet },
      cleanupSupportLogs: mockCleanupSupportLogs,
    }));
    mockUploadFiles.mockResolvedValue(['token']);
    mockCreateTicket.mockResolvedValue({ success: true, ticketId: 1 });
  });

  afterEach(() => {
    jest.useRealTimers();
    consoleErrorSpy.mockRestore();
    delete (window as { electronAPI?: unknown }).electronAPI;
  });

  describe('filling in', () => {
    it('starts empty without a saved address', async () => {
      await openForm();
      expect(mockStoreGet).toHaveBeenCalledWith('lastSupportEmail');
      expect(emailField()).toHaveValue('');
    });

    it('fills in the saved address, which can be edited and sent', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      await openForm();
      expect(emailField()).toHaveValue(SAVED_EMAIL);

      await submit(NEW_EMAIL);
      expect(mockCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({ email: NEW_EMAIL }),
      );
    });

    it('sends and saves the filled-in address when it is left as it is', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      await openForm();
      await submit();

      expect(mockCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({ email: SAVED_EMAIL }),
      );
      expect(mockStoreSet).toHaveBeenCalledWith(
        'lastSupportEmail',
        SAVED_EMAIL,
      );
    });

    it('refuses a filled-in address that was cleared', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      await openForm();
      await submit('');

      expect(
        await screen.findByText('Please enter a valid email!'),
      ).toBeInTheDocument();
      expect(mockCreateTicket).not.toHaveBeenCalled();
    });

    it('fills in only the email', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      await openForm();

      expect(emailField()).toHaveValue(SAVED_EMAIL);
      expect(screen.getByLabelText('Subject')).toHaveValue('');
      expect(screen.getByLabelText('Describe the issue in detail')).toHaveValue(
        '',
      );
      expect(screen.getByTestId('attachments')).toHaveTextContent('0');
      expect(screen.getByRole('checkbox')).toBeChecked();
    });

    it('keeps typed text when the read finishes late', async () => {
      const read = deferred<string>();
      mockStoreGet.mockReturnValue(read.promise);
      await openForm();
      type('Your email', 'typed');

      await act(async () => read.resolve(SAVED_EMAIL));
      expect(emailField()).toHaveValue('typed');
    });

    it('keeps a cleared field empty when the read finishes late', async () => {
      const read = deferred<string>();
      mockStoreGet.mockReturnValue(read.promise);
      await openForm();
      type('Your email', 'typed');
      type('Your email', '');

      await act(async () => read.resolve(SAVED_EMAIL));
      expect(emailField()).toHaveValue('');
    });

    it('ignores a read that finishes after the form closed', async () => {
      const lateRead = deferred<string>();
      mockStoreGet.mockReturnValueOnce(lateRead.promise);
      const form = await openForm();
      await form.close();
      await form.reopen();

      await act(async () => lateRead.resolve(SAVED_EMAIL));
      expect(emailField()).toHaveValue('');
    });

    it('reads once per opening, not on every render', async () => {
      const form = await openForm();
      form.rerender();
      await flush();
      expect(mockStoreGet).toHaveBeenCalledTimes(1);

      await form.close();
      await form.reopen();
      expect(mockStoreGet).toHaveBeenCalledTimes(2);
    });

    it('starts empty and shows no error when the read fails', async () => {
      mockStoreGet.mockRejectedValue(new Error('no store'));
      await openForm();

      expect(emailField()).toHaveValue('');
      expect(screen.getByText('Contact Support')).toBeInTheDocument();
      expect(mockLogEvent.mock.calls).toEqual([
        ['Failed to read the last support email'],
      ]);
    });

    it('opens and sends without a store', async () => {
      mockUseElectronApi.mockReturnValue({});
      await openForm();
      expect(emailField()).toHaveValue('');

      await submit(NEW_EMAIL);
      expect(screen.getByText('Request Submitted!')).toBeInTheDocument();
    });

    it.each([[42], [{ email: SAVED_EMAIL }], [null], [undefined], [true]])(
      'ignores a non-text value: %p',
      async (value) => {
        mockStoreGet.mockResolvedValue(value);
        await openForm();
        expect(emailField()).toHaveValue('');
      },
    );

    it('fills in the saved address on the "An unexpected error occurred" screen', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      const Crash = () => {
        throw new Error('crash');
      };
      render(
        <ErrorBoundary>
          <Crash />
        </ErrorBoundary>,
      );
      fireEvent.click(screen.getByText('Contact Support'));

      await waitFor(() => expect(emailField()).toHaveValue(SAVED_EMAIL));
    });
  });

  describe('saving', () => {
    it('saves the address of a sent request and shows it on reopening', async () => {
      jest.useFakeTimers();
      mockStoreGet.mockResolvedValueOnce(SAVED_EMAIL);
      const form = await openForm();
      await submit(NEW_EMAIL);

      expect(screen.getByText('Request Submitted!')).toBeInTheDocument();
      expect(mockStoreSet).toHaveBeenCalledTimes(1);
      expect(mockStoreSet).toHaveBeenCalledWith('lastSupportEmail', NEW_EMAIL);

      await form.close();
      await form.reopen();
      // The success screen gives way to the form only after a delay.
      act(() => {
        jest.advanceTimersByTime(250);
      });
      expect(emailField()).toHaveValue(NEW_EMAIL);
    });

    it('saves nothing on cancel and shows the saved address again', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      const form = await openForm();
      type('Your email', NEW_EMAIL);
      await form.close();
      await form.reopen();

      expect(mockStoreSet).not.toHaveBeenCalled();
      expect(emailField()).toHaveValue(SAVED_EMAIL);
    });

    it.each([
      [
        'pearl-api refuses it',
        () => mockCreateTicket.mockResolvedValue({ success: false, error: '' }),
      ],
      [
        'Pearl is offline',
        () => mockCreateTicket.mockRejectedValue(new Error('offline')),
      ],
    ])('saves nothing when the request fails: %s', async (_, fail) => {
      fail();
      await openForm();
      await submit(NEW_EMAIL);

      expect(screen.getByText('Request Submission Failed')).toBeInTheDocument();
      expect(mockStoreSet).not.toHaveBeenCalled();
    });

    it('shows the saved address after a failed request is dismissed, then saves the retried one', async () => {
      mockStoreGet.mockResolvedValue(SAVED_EMAIL);
      mockCreateTicket.mockResolvedValueOnce({ success: false, error: '' });
      const form = await openForm();
      await submit(NEW_EMAIL);
      expect(screen.getByText('Request Submission Failed')).toBeInTheDocument();

      await form.close();
      await form.reopen();
      expect(emailField()).toHaveValue(SAVED_EMAIL);

      await submit(NEW_EMAIL);
      expect(screen.getByText('Request Submitted!')).toBeInTheDocument();
      expect(mockStoreSet.mock.calls).toEqual([
        ['lastSupportEmail', NEW_EMAIL],
      ]);
    });

    it('saves the address when an attachment fails to upload', async () => {
      mockUploadFiles.mockResolvedValue([]);
      await openForm();
      await submit(NEW_EMAIL);
      expect(mockStoreSet).toHaveBeenCalledWith('lastSupportEmail', NEW_EMAIL);
    });

    it('still shows "Request Submitted!" when the save fails, and never logs the address', async () => {
      mockStoreSet.mockRejectedValue(new Error(`cannot write ${NEW_EMAIL}`));
      await openForm();
      await submit(NEW_EMAIL);

      expect(screen.getByText('Request Submitted!')).toBeInTheDocument();
      expect(mockLogEvent.mock.calls).toEqual([
        ['Failed to save the last support email'],
      ]);
      const logged = consoleErrorSpy.mock.calls.flat().map(String).join('\n');
      expect(logged).not.toContain(NEW_EMAIL);
    });

    it('still shows "Request Submitted!" and cleans up when the save never finishes', async () => {
      mockStoreSet.mockReturnValue(new Promise(() => {}));
      await openForm();
      await submit(NEW_EMAIL);
      expect(screen.getByText('Request Submitted!')).toBeInTheDocument();
      expect(mockCleanupSupportLogs).toHaveBeenCalledTimes(1);
    });
  });
});
