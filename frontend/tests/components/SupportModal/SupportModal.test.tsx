import Schema, {
  type RuleItem,
  type ValidateError,
} from '@rc-component/async-validator';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';

import { SupportModal } from '../../../components/SupportModal/SupportModal';
// ---------------------------------------------------------------------------
// Import under test (after mocks)
// ---------------------------------------------------------------------------
import { useUploadSupportFiles } from '../../../components/SupportModal/useUploadSupportFiles';
import { SUPPORT_URL } from '../../../constants/urls';
import { SupportService } from '../../../service/Support';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

const mockCleanupSupportLogs = jest.fn(() => Promise.resolve());
const mockTermsAndConditionsWindowShow = jest.fn();
const mockResetFields = jest.fn();

jest.mock('../../../hooks', () => ({
  useElectronApi: jest.fn(() => ({
    cleanupSupportLogs: mockCleanupSupportLogs,
    termsAndConditionsWindow: { show: mockTermsAndConditionsWindowShow },
  })),
}));

jest.mock('../../../service/Support', () => ({
  SupportService: {
    createTicket: jest.fn(),
  },
}));

const mockUploadFiles = jest.fn(() => Promise.resolve(['token1', 'token2']));

jest.mock('../../../components/SupportModal/useUploadSupportFiles', () => ({
  useUploadSupportFiles: jest.fn(() => ({
    uploadFiles: mockUploadFiles,
  })),
}));

// Capture FileUploadWithList props so we can invoke onChange/onRemoveFile
let capturedFileUploadProps: {
  onChange?: (info: { fileList: Array<{ uid: string; name: string }> }) => void;
  onRemoveFile?: (uid: string) => void;
} = {};

jest.mock('../../../components/SupportModal/FileUpload', () => ({
  FileUploadWithList: (props: Record<string, unknown>) => {
    capturedFileUploadProps = props as typeof capturedFileUploadProps;
    return <div data-testid="file-upload" />;
  },
}));

jest.mock('../../../components/custom-icons', () => ({
  SuccessOutlined: () => <div data-testid="success-icon" />,
  WarningOutlined: () => <div data-testid="warning-icon" />,
}));

// Capture the onFinish handler from the Antd Form
let capturedOnFinish: ((values: Record<string, unknown>) => void) | null = null;
const capturedRules: Record<string, Array<Record<string, unknown>>> = {};
const capturedHelp: Record<string, unknown> = {};
let capturedModalStyles: Record<string, React.CSSProperties> | undefined;

jest.mock('antd', () => {
  const actual = jest.requireActual('antd');

  const MockForm = Object.assign(
    ({
      onFinish,
      children,
      id,
      className,
    }: {
      onFinish?: (values: Record<string, unknown>) => void;
      children: React.ReactNode;
      id?: string;
      className?: string;
    }) => {
      capturedOnFinish = onFinish ?? null;
      return (
        <form data-testid="support-form" id={id} className={className}>
          {children}
        </form>
      );
    },
    {
      Item: ({
        children,
        label,
        extra,
        name,
        rules,
        help,
      }: {
        children: React.ReactNode;
        label?: React.ReactNode;
        extra?: React.ReactNode;
        name?: string;
        rules?: Array<Record<string, unknown>>;
        help?: React.ReactNode;
      }) => {
        if (name) {
          capturedRules[name] = rules ?? [];
          capturedHelp[name] = help;
        }
        return (
          <div>
            {label && <div>{label}</div>}
            {children}
            {extra && <div>{extra}</div>}
          </div>
        );
      },
      useForm: () => [{ resetFields: mockResetFields }],
    },
  );

  return {
    ...actual,
    Form: MockForm,
  };
});

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'styled-components',
  () => require('../../mocks/styledComponents').styledComponentsMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

jest.mock('../../../components/ui', () => ({
  FormLabel: ({ children }: { children: React.ReactNode }) => (
    <label>{children}</label>
  ),
  Modal: ({
    title,
    open,
    children,
    action,
    description,
    onCancel,
    header,
    footer,
    styles,
  }: {
    title?: string;
    open?: boolean;
    children?: React.ReactNode;
    action?: React.ReactNode;
    description?: React.ReactNode;
    onCancel?: () => void;
    header?: React.ReactNode;
    footer?: React.ReactNode;
    styles?: Record<string, React.CSSProperties>;
  }) => {
    capturedModalStyles = styles;
    return open ? (
      <div data-testid="modal">
        {header}
        {title && <div data-testid="modal-title">{title}</div>}
        {description && (
          <div data-testid="modal-description">{description}</div>
        )}
        {action}
        {children}
        {footer && <div data-testid="modal-footer">{footer}</div>}
        {onCancel && (
          <button data-testid="modal-cancel" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    ) : null;
  },
  RequiredMark: undefined,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mockOnClose = jest.fn();

const renderModal = (
  props: { open?: boolean; shouldUseFallbackLogs?: boolean } = {},
) => {
  const { open = true, shouldUseFallbackLogs } = props;
  return render(
    <SupportModal
      open={open}
      onClose={mockOnClose}
      shouldUseFallbackLogs={shouldUseFallbackLogs}
    />,
  );
};

const MOCK_FORM_VALUES = {
  email: 'test@example.com',
  subject: 'Test Subject',
  description: 'Test description of the issue',
  shouldShareLogs: true,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SupportModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedOnFinish = null;
    capturedFileUploadProps = {};
  });

  // -------------------------------------------------------------------------
  // Render states
  // -------------------------------------------------------------------------

  describe('render states', () => {
    it('renders the form with "Contact Support" title when open', () => {
      renderModal();

      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Contact Support',
      );
      expect(screen.getByTestId('support-form')).toBeInTheDocument();
      expect(screen.getByTestId('file-upload')).toBeInTheDocument();
    });

    it('leaves only the checkbox spacing between the box and the logs label (row 63b)', () => {
      renderModal();

      const label = screen
        .getByText(/Share Pearl app logs/)
        .closest('.ant-checkbox-wrapper > span + span > div');
      expect(label).toBeInTheDocument();
      expect(label).not.toHaveClass('ml-4');
    });

    it('does not render anything when open is false', () => {
      renderModal({ open: false });

      expect(screen.queryByTestId('modal')).not.toBeInTheDocument();
    });

    it('renders success state with ticket ID after successful submission', async () => {
      const mockTicketId = 12345;
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: mockTicketId,
      });

      renderModal();

      expect(capturedOnFinish).toBeTruthy();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submitted!',
      );
      expect(screen.getByTestId('success-icon')).toBeInTheDocument();
      expect(screen.getByTestId('modal-description')).toHaveTextContent(
        `Your request ID is #${mockTicketId}`,
      );
    });

    it('renders error state with Discord link after failed submission', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Something went wrong',
      });

      renderModal();

      expect(capturedOnFinish).toBeTruthy();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submission Failed',
      );
      expect(screen.getByTestId('warning-icon')).toBeInTheDocument();

      const discordLink = screen.getByRole('link');
      expect(discordLink).toHaveAttribute('href', SUPPORT_URL);
      expect(discordLink).toHaveAttribute('target', '_blank');
      expect(discordLink).toHaveAttribute('rel', 'noopener noreferrer');
    });
  });

  // -------------------------------------------------------------------------
  // Form submission flow
  // -------------------------------------------------------------------------

  describe('form submission flow', () => {
    it('calls uploadFiles and createTicket with correct args on successful submit', async () => {
      const mockTicketId = 99;
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: mockTicketId,
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(mockUploadFiles).toHaveBeenCalledWith([], true);
      expect(SupportService.createTicket).toHaveBeenCalledWith({
        email: MOCK_FORM_VALUES.email,
        subject: MOCK_FORM_VALUES.subject,
        description: MOCK_FORM_VALUES.description,
        uploadTokens: ['token1', 'token2'],
        tags: ['pearl', 'support'],
      });
      expect(mockCleanupSupportLogs).toHaveBeenCalled();
    });

    it('sets error state when createTicket returns success=false', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Ticket creation failed',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submission Failed',
      );
      expect(mockCleanupSupportLogs).toHaveBeenCalled();
    });

    it('sets error state when an exception is thrown during submission', async () => {
      mockUploadFiles.mockRejectedValueOnce(new Error('Network error'));

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submission Failed',
      );
      expect(mockCleanupSupportLogs).toHaveBeenCalled();
    });

    it('calls cleanupSupportLogs even when submission fails', async () => {
      (SupportService.createTicket as jest.Mock).mockRejectedValueOnce(
        new Error('Unexpected error'),
      );

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(mockCleanupSupportLogs).toHaveBeenCalledTimes(1);
    });
  });

  // -------------------------------------------------------------------------
  // shouldUseFallbackLogs prop
  // -------------------------------------------------------------------------

  describe('shouldUseFallbackLogs prop', () => {
    it('passes shouldUseFallbackLogs=false by default to useUploadSupportFiles', () => {
      renderModal();

      expect(useUploadSupportFiles).toHaveBeenCalledWith({
        shouldUseFallbackLogs: false,
      });
    });

    it('passes shouldUseFallbackLogs=true when prop is set', () => {
      renderModal({ shouldUseFallbackLogs: true });

      expect(useUploadSupportFiles).toHaveBeenCalledWith({
        shouldUseFallbackLogs: true,
      });
    });
  });

  // -------------------------------------------------------------------------
  // handleClose behavior
  // -------------------------------------------------------------------------

  describe('handleClose behavior', () => {
    it('calls onClose when cancel is triggered on the form modal', async () => {
      renderModal();

      const cancelButton = screen.getByTestId('modal-cancel');

      await act(async () => {
        cancelButton.click();
      });

      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('resets the form when closing', async () => {
      renderModal();

      const cancelButton = screen.getByTestId('modal-cancel');

      await act(async () => {
        cancelButton.click();
      });

      expect(mockResetFields).toHaveBeenCalled();
    });

    it('calls onClose when closing the success modal', async () => {
      const mockTicketId = 42;
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: mockTicketId,
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      // Now in success state, click cancel/close
      const cancelButton = screen.getByTestId('modal-cancel');

      await act(async () => {
        cancelButton.click();
      });

      expect(mockOnClose).toHaveBeenCalled();
    });

    it('calls onClose and resets isError when closing the error modal', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Failed',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      // Now in error state
      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submission Failed',
      );

      const cancelButton = screen.getByTestId('modal-cancel');

      await act(async () => {
        cancelButton.click();
      });

      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // VALIDATION_RULES static assertion
  // -------------------------------------------------------------------------

  describe('VALIDATION_RULES', () => {
    it('renders form items with required validation labels', () => {
      renderModal();

      // Check that the form renders labels for the required fields
      expect(screen.getByText('Your email')).toBeInTheDocument();
      expect(screen.getByText('Subject')).toBeInTheDocument();
      expect(
        screen.getByText('Describe the issue in detail'),
      ).toBeInTheDocument();
    });

    it('renders the attachments field as optional', () => {
      renderModal();

      expect(screen.getByText('Attachments (optional)')).toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Form content assertions
  // -------------------------------------------------------------------------

  describe('form content', () => {
    it('renders the submit button with correct text', () => {
      renderModal();

      expect(screen.getByText('Submit Issue')).toBeInTheDocument();
    });

    it('renders the cancel button', () => {
      renderModal();

      // There are two "Cancel" texts: one from the antd Button in the form and one from the mock modal onCancel
      const cancelButtons = screen.getAllByText('Cancel');
      expect(cancelButtons.length).toBeGreaterThanOrEqual(1);
    });

    it('renders the Pearl Terms link text', () => {
      renderModal();

      expect(screen.getByText('Pearl Terms')).toBeInTheDocument();
    });

    it('renders the support description text', () => {
      renderModal();

      expect(
        screen.getByText(
          /Fill out the form below and the Valory support team will get back to you via email/,
        ),
      ).toBeInTheDocument();
    });

    it('puts Cancel and Submit Issue in a fixed footer that still submits the form (row 177b)', () => {
      renderModal();

      const footer = screen.getByTestId('modal-footer');
      const form = screen.getByTestId('support-form');
      const submit = screen.getByRole('button', { name: 'Submit Issue' });
      expect(footer).toContainElement(submit);
      expect(form).not.toContainElement(submit);
      expect(submit).toHaveAttribute('type', 'submit');
      expect((submit as HTMLButtonElement).form).toBe(form);
      expect(footer).toHaveTextContent('Cancel');
    });

    it('scrolls only the body of a modal at most 640px high (row 177b)', () => {
      renderModal();

      expect(capturedModalStyles?.content).toMatchObject({
        display: 'flex',
        flexDirection: 'column',
        maxHeight: 640,
        padding: 0,
        overflow: 'hidden',
      });
      expect(capturedModalStyles?.body).toMatchObject({
        minHeight: 0,
        overflowY: 'auto',
      });
      expect(capturedModalStyles?.footer).toMatchObject({
        margin: 0,
        padding: '24px 32px 32px',
        background: '#ffffff',
      });
    });

    it('ends the fields where Submit Issue ends, with or without a scrollbar (row 177b)', () => {
      renderModal();

      expect(capturedModalStyles?.body).toMatchObject({
        scrollbarGutter: 'stable',
        padding: '32px 26px 0 32px',
      });
    });

    it('keeps 16px between the description and the first field (row 177c)', () => {
      renderModal();

      // The description keeps the styled Text's 4px bottom margin.
      expect(screen.getByTestId('support-form')).toHaveClass('mt-12');
    });

    it('renders the checkbox label for sharing logs', () => {
      renderModal();

      expect(
        screen.getByText(
          /Share Pearl app logs to help the support team solve this faster/,
        ),
      ).toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Success modal content
  // -------------------------------------------------------------------------

  describe('success modal content', () => {
    it('displays the Close button in success state', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: 777,
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByText('Close')).toBeInTheDocument();
    });

    it('includes inbox message in success description', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: 555,
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      await waitFor(() => {
        expect(screen.getByTestId('modal-description')).toHaveTextContent(
          'Keep an eye on your inbox for the response from the support team',
        );
      });
    });
  });

  // -------------------------------------------------------------------------
  // Error modal content
  // -------------------------------------------------------------------------

  describe('error modal content', () => {
    it('displays retry and Discord alternative text', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Server error',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(screen.getByTestId('modal-description')).toHaveTextContent(
        'Please try contacting the Valory support team again',
      );
      expect(screen.getByTestId('modal-description')).toHaveTextContent(
        'you can contact the Olas community on Telegram',
      );
    });

    it('renders Telegram link text', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Server error',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(
        screen.getByText(/Visit Olas community on Telegram/),
      ).toBeInTheDocument();
    });

    it('keeps 12px between the description and the Telegram link (row 178a)', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Server error',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      const link = screen.getByRole('link');
      expect(link).toHaveClass('mt-12');
      expect(link).not.toHaveClass('mt-32');
    });

    it('marks the Telegram link with the tabler arrow-up-right icon (row 52)', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'Server error',
      });

      renderModal();

      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      const link = screen.getByText(/Visit Olas community on Telegram/);
      // The diagonal stroke of tabler's arrow-up-right; Feather's external-link has none.
      expect(link.querySelector('svg path[d="M17 7l-10 10"]')).toBeTruthy();
    });
  });

  // -------------------------------------------------------------------------
  // Component handlers (handleFileChange, handleRemoveFile, terms link)
  // -------------------------------------------------------------------------

  describe('component handlers', () => {
    it('updates uploaded files via handleFileChange (onChange)', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: 1,
      });

      renderModal();

      // Simulate adding files via the FileUploadWithList onChange prop
      const mockFiles = [
        { uid: 'file-1', name: 'screenshot.png' },
        { uid: 'file-2', name: 'log.zip' },
      ];

      await act(async () => {
        capturedFileUploadProps.onChange?.({ fileList: mockFiles });
      });

      // Submit the form — uploadFiles should receive the updated file list
      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(mockUploadFiles).toHaveBeenCalledWith(mockFiles, true);
    });

    it('removes a file via handleRemoveFile (onRemoveFile)', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: 2,
      });

      renderModal();

      // Add two files
      const mockFiles = [
        { uid: 'file-1', name: 'screenshot.png' },
        { uid: 'file-2', name: 'log.zip' },
      ];

      await act(async () => {
        capturedFileUploadProps.onChange?.({ fileList: mockFiles });
      });

      // Remove the first file
      await act(async () => {
        capturedFileUploadProps.onRemoveFile?.('file-1');
      });

      // Submit — only file-2 should remain
      await act(async () => {
        await capturedOnFinish!(MOCK_FORM_VALUES);
      });

      expect(mockUploadFiles).toHaveBeenCalledWith(
        [{ uid: 'file-2', name: 'log.zip' }],
        true,
      );
    });

    it('calls termsAndConditionsWindow.show when Pearl Terms link is clicked', async () => {
      renderModal();

      const termsLink = screen.getByText('Pearl Terms');

      await act(async () => {
        termsLink.click();
      });

      expect(mockTermsAndConditionsWindowShow).toHaveBeenCalledTimes(1);
    });
  });

  describe('length limits', () => {
    const fields = () => {
      const [, subject, description] = screen.getAllByRole('textbox');
      return { subject, description };
    };

    const paste = (field: HTMLElement, text: string) =>
      fireEvent.paste(field, { clipboardData: { getData: () => text } });

    it('stops typing in the subject at 100 and the description at 2,000 characters', () => {
      renderModal();
      const { subject, description } = fields();

      expect(subject).toHaveAttribute('maxLength', '100');
      expect(description).toHaveAttribute('maxLength', '2000');
    });

    it('shows a note when a paste is cut at the limit', () => {
      renderModal();
      const { subject, description } = fields();

      paste(description, 'd'.repeat(2500));
      expect(screen.getByText('Cut to 2,000 characters.')).toBeInTheDocument();
      expect(
        screen.queryByText('Cut to 100 characters.'),
      ).not.toBeInTheDocument();

      paste(subject, 's'.repeat(101));
      expect(screen.getByText('Cut to 100 characters.')).toBeInTheDocument();
    });

    it('shows no note for a paste that fits exactly', () => {
      renderModal();
      const { subject, description } = fields();

      paste(subject, 's'.repeat(100));
      paste(description, 'd'.repeat(2000));

      expect(screen.queryByText(/^Cut to/)).not.toBeInTheDocument();
    });

    it('shows no note for a Windows line-ending paste that fits once normalised', () => {
      renderModal();
      const { subject, description } = fields();

      paste(description, 'line\r\n'.repeat(400));
      paste(subject, `${'s'.repeat(49)}\r\n${'s'.repeat(50)}`);

      expect(screen.queryByText(/^Cut to/)).not.toBeInTheDocument();
    });

    it('counts a subject line break as the space the field inserts', () => {
      renderModal();
      const { subject } = fields();

      paste(subject, `${'s'.repeat(50)}\r\n${'s'.repeat(50)}`);

      expect(screen.getByText('Cut to 100 characters.')).toBeInTheDocument();
    });

    it('keeps the subject note when the cut stops before an emoji', () => {
      renderModal();
      const { subject } = fields();
      const pasted = `a${'😀'.repeat(60)}`;

      paste(subject, pasted);
      fireEvent.change(subject, { target: { value: pasted.slice(0, 99) } });

      expect(screen.getByText('Cut to 100 characters.')).toBeInTheDocument();
    });

    it('counts every line break a description paste keeps', () => {
      renderModal();
      const { description } = fields();

      paste(description, 'x\n'.repeat(1001));

      expect(screen.getByText('Cut to 2,000 characters.')).toBeInTheDocument();
    });

    it('clears each note once its field is edited below the limit', () => {
      renderModal();
      const { subject, description } = fields();
      paste(subject, 's'.repeat(101));
      paste(description, 'd'.repeat(2500));

      fireEvent.change(subject, { target: { value: 's'.repeat(99) } });
      expect(
        screen.queryByText('Cut to 100 characters.'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Cut to 2,000 characters.')).toBeInTheDocument();

      fireEvent.change(description, { target: { value: 'd'.repeat(1999) } });
      expect(
        screen.queryByText('Cut to 2,000 characters.'),
      ).not.toBeInTheDocument();
    });

    it('clears the notes when the modal is closed', () => {
      renderModal();
      const { subject, description } = fields();
      paste(subject, 's'.repeat(101));
      paste(description, 'd'.repeat(2001));

      fireEvent.click(screen.getByTestId('modal-cancel'));

      expect(mockResetFields).toHaveBeenCalled();
      expect(screen.queryByText(/^Cut to/)).not.toBeInTheDocument();
    });

    // Runs a field's captured rules through antd's own validation engine.
    const firstRefusal = (field: string, value: string) =>
      new Schema({ [field]: capturedRules[field] as RuleItem[] })
        .validate({ [field]: value })
        .then(
          () => undefined,
          ({ errors }: { errors: ValidateError[] }) => errors[0].message,
        );

    it.each([
      ['subject', 100],
      ['description', 2000],
    ])(
      'lets a %s of exactly %i characters through validation',
      async (field, limit) => {
        renderModal();

        expect(await firstRefusal(field, 'x'.repeat(limit))).toBeUndefined();
        expect(
          await firstRefusal(field, '😀'.repeat(limit / 2)),
        ).toBeUndefined();
      },
    );

    it.each([
      ['subject', 100, 'Subject must be 100 characters or fewer'],
      ['description', 2000, 'Description must be 2,000 characters or fewer'],
    ])(
      "refuses a %s over %i UTF-16 units with pearl-api's wording",
      async (field, limit, message) => {
        renderModal();

        expect(await firstRefusal(field, 'x'.repeat(limit + 1))).toBe(message);
        expect(await firstRefusal(field, '😀'.repeat(limit / 2 + 1))).toBe(
          message,
        );
      },
    );

    it('keeps the validation message slot free while a cut note shows', () => {
      renderModal();
      const { subject, description } = fields();

      paste(subject, 's'.repeat(101));
      paste(description, 'd'.repeat(2001));

      expect(screen.getByText('Cut to 100 characters.')).toBeInTheDocument();
      expect(screen.getByText('Cut to 2,000 characters.')).toBeInTheDocument();
      expect(
        screen.getByText(
          'If possible, outline the steps to reproduce your issue.',
        ),
      ).toBeInTheDocument();
      expect(capturedHelp.subject).toBeUndefined();
      expect(capturedHelp.description).toBeUndefined();
    });

    it('sends a subject of exactly 100 and a description of exactly 2,000 characters', async () => {
      (SupportService.createTicket as jest.Mock).mockResolvedValueOnce({
        success: true,
        ticketId: 4321,
      });
      renderModal();

      await act(async () => {
        await capturedOnFinish!({
          ...MOCK_FORM_VALUES,
          subject: 's'.repeat(100),
          description: 'd'.repeat(2000),
        });
      });

      expect(SupportService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: 's'.repeat(100),
          description: 'd'.repeat(2000),
        }),
      );
      expect(screen.getByTestId('modal-title')).toHaveTextContent(
        'Request Submitted!',
      );
    });
  });
});
