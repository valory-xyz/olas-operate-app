import {
  Button,
  Checkbox,
  Flex,
  Form,
  Input,
  ModalProps,
  Typography,
  UploadFile,
} from 'antd';
import type { Rule } from 'antd/es/form';
import { UploadChangeParam } from 'antd/es/upload';
import { delay } from 'lodash';
import { useCallback, useId, useState } from 'react';
import { TbArrowUpRight, TbX } from 'react-icons/tb';
import styled from 'styled-components';

import { FormLabel, Modal, RequiredMark } from '@/components/ui';
import { COLOR, SUPPORT_URL } from '@/constants';
import { useElectronApi } from '@/hooks';
import { SupportService } from '@/service/Support';

import { SuccessOutlined, WarningOutlined } from '../custom-icons';
import { FileUploadWithList } from './FileUpload';
import { useCutOnPaste } from './useCutOnPaste';
import { useUploadSupportFiles } from './useUploadSupportFiles';

const { Text: AntdText } = Typography;

const Text = styled(AntdText)`
  margin-top: -4px;
  margin-bottom: 4px;
`;

const SUPPORT_SUBJECT_MAX_CHARS = 100;
const SUPPORT_DESCRIPTION_MAX_CHARS = 2000;

// Not antd's `max`, which counts an emoji as one character; maxLength and pearl-api count UTF-16 units.
const maxLengthRule = (maxLength: number, message: string): Rule => ({
  validator: (_, value?: string) =>
    !value || value.length <= maxLength
      ? Promise.resolve()
      : Promise.reject(new Error(message)),
});

const VALIDATION_RULES: { [key: string]: Rule[] } = {
  EMAIL: [
    { required: true, type: 'email', message: 'Please enter a valid email!' },
  ],
  SUBJECT: [
    { required: true, message: 'Please enter a subject!' },
    maxLengthRule(
      SUPPORT_SUBJECT_MAX_CHARS,
      'Subject must be 100 characters or fewer',
    ),
  ],
  DESCRIPTION: [
    { required: true, message: 'Please describe your issue!' },
    maxLengthRule(
      SUPPORT_DESCRIPTION_MAX_CHARS,
      'Description must be 2,000 characters or fewer',
    ),
  ],
} as const;

const SUPPORT_TAGS = ['pearl', 'support'] as const;

const CUT_NOTE = {
  subject: 'Cut to 100 characters.',
  description: 'Cut to 2,000 characters.',
} as const;

// Only the body scrolls, so the footer and the close button stay in place.
const MODAL_STYLES: ModalProps['styles'] = {
  content: {
    display: 'flex',
    flexDirection: 'column',
    maxHeight: 640,
    padding: 0,
    overflow: 'hidden',
  },
  body: {
    flex: '1 1 auto',
    minHeight: 0,
    overflowY: 'auto',
    // The always-reserved 6 px scrollbar makes up the rest of the 32 px right inset, so the fields line up with
    // Submit Issue whether or not the body scrolls.
    scrollbarGutter: 'stable',
    padding: '32px 26px 0 32px',
  },
  footer: {
    margin: 0,
    padding: '24px 32px 32px',
    background: COLOR.WHITE,
  },
};

// Beats the global textarea padding so the text lines up with the one-line fields.
const DescriptionTextArea = styled(Input.TextArea)`
  &&& {
    padding-inline: 11px !important;
  }
`;

const CheckboxLabel = () => (
  <Flex vertical gap={4}>
    <Text type="secondary" className="text-sm">
      Share Pearl app logs to help the support team solve this faster.
    </Text>
    <Text className="text-neutral-tertiary text-xs">
      * Logs don&apos;t contain any sensitive information and are collected for
      debugging purposes.
    </Text>
  </Flex>
);

type SupportModalFormValues = {
  email: string;
  subject: string;
  description: string;
  shouldShareLogs: boolean;
};

export const SupportModal = ({
  open,
  onClose,
  shouldUseFallbackLogs = false,
}: {
  open: boolean;
  onClose: () => void;
  /** When true, uses fallback logs that fetch data directly via API (for ErrorBoundary scenarios) */
  shouldUseFallbackLogs?: boolean;
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadFile[]>([]);
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [isError, setIsError] = useState<boolean>(false);

  const [form] = Form.useForm<SupportModalFormValues>();
  // Submit Issue sits in the modal footer, outside the form it submits.
  const formId = useId();
  const { cleanupSupportLogs, termsAndConditionsWindow } = useElectronApi();
  const { uploadFiles } = useUploadSupportFiles({ shouldUseFallbackLogs });
  const subjectCut = useCutOnPaste(SUPPORT_SUBJECT_MAX_CHARS);
  const descriptionCut = useCutOnPaste(SUPPORT_DESCRIPTION_MAX_CHARS);

  const handleSubmit = useCallback(
    async (values: SupportModalFormValues) => {
      setIsSubmitting(true);
      try {
        const { email, subject, description, shouldShareLogs } = values;

        const uploadTokens = await uploadFiles(uploadedFiles, shouldShareLogs);
        const createTicketResult = await SupportService.createTicket({
          email,
          subject,
          description,
          uploadTokens,
          tags: [...SUPPORT_TAGS],
        });

        if (!createTicketResult.success) {
          throw new Error(createTicketResult.error);
        }

        setTicketId(createTicketResult.ticketId);
      } catch (error) {
        setIsError(true);
      } finally {
        await cleanupSupportLogs?.();
        setIsSubmitting(false);
      }
    },
    [uploadFiles, uploadedFiles, cleanupSupportLogs],
  );

  const resetFormFields = () => {
    form.resetFields();
    setUploadedFiles([]);
    subjectCut.reset();
    descriptionCut.reset();
  };

  const handleFileChange = (info: UploadChangeParam<UploadFile>) => {
    setUploadedFiles(info.fileList);
  };

  const handleClose = () => {
    resetFormFields();
    setIsSubmitting(false);
    onClose();

    if (ticketId) {
      // Delay to ensure that we don't switch to the main modal while closing.
      delay(() => setTicketId(null), 250);
    }
  };

  const handleRemoveFile = (uid: string) => {
    setUploadedFiles((prev) => prev.filter((file) => file.uid !== uid));
  };

  if (ticketId) {
    return (
      <Modal
        open={open}
        onCancel={handleClose}
        header={<SuccessOutlined />}
        title="Request Submitted!"
        description={`Your request ID is #${ticketId}. Keep an eye on your inbox for the response from the support team.`}
        action={
          <Button type="primary" onClick={handleClose} block className="mt-32">
            Close
          </Button>
        }
      />
    );
  }

  if (isError) {
    return (
      <Modal
        open={open}
        onCancel={() => {
          handleClose();
          setIsError(false);
        }}
        header={<WarningOutlined />}
        closable
        title="Request Submission Failed"
        description="Please try contacting the Valory support team again. Alternatively, you can contact the Olas community on Telegram."
        action={
          <a
            href={SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex align-center mt-12"
          >
            Visit Olas community on Telegram{' '}
            <TbArrowUpRight
              color={COLOR.PURPLE}
              fontSize={20}
              className="ml-4"
            />
          </a>
        }
      />
    );
  }

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      size="large"
      destroyOnHidden
      maskClosable={false}
      styles={MODAL_STYLES}
      closable
      closeIcon={<TbX size={16} />}
      title="Contact Support"
      action={
        <>
          <Text type="secondary" className="text-sm">
            Fill out the form below and the Valory support team will get back to
            you via email. The team usually responds within 2 business days.
          </Text>

          <Form
            id={formId}
            form={form}
            onFinish={handleSubmit}
            layout="vertical"
            className="mt-12 w-full"
            requiredMark={RequiredMark}
          >
            <Form.Item
              label={<FormLabel>Your email</FormLabel>}
              name="email"
              rules={VALIDATION_RULES.EMAIL}
            >
              <Input />
            </Form.Item>

            <Form.Item
              label={<FormLabel>Subject</FormLabel>}
              name="subject"
              rules={VALIDATION_RULES.SUBJECT}
              extra={
                subjectCut.isCut && (
                  <Text type="secondary" className="text-sm mt-4">
                    {CUT_NOTE.subject}
                  </Text>
                )
              }
            >
              <Input
                maxLength={SUPPORT_SUBJECT_MAX_CHARS}
                onPaste={subjectCut.onPaste}
                onChange={subjectCut.onChange}
              />
            </Form.Item>

            <Form.Item
              label={<FormLabel>Describe the issue in detail</FormLabel>}
              name="description"
              rules={VALIDATION_RULES.DESCRIPTION}
              extra={
                <Flex vertical>
                  <Text type="secondary" className="text-sm mt-4">
                    If possible, outline the steps to reproduce your issue.
                  </Text>
                  {descriptionCut.isCut && (
                    <Text type="secondary" className="text-sm mt-4">
                      {CUT_NOTE.description}
                    </Text>
                  )}
                </Flex>
              }
            >
              <DescriptionTextArea
                rows={4}
                maxLength={SUPPORT_DESCRIPTION_MAX_CHARS}
                onPaste={descriptionCut.onPaste}
                onChange={descriptionCut.onChange}
              />
            </Form.Item>

            <Form.Item
              label={<FormLabel>Attachments (optional)</FormLabel>}
              name="attachments"
            >
              <FileUploadWithList
                onChange={handleFileChange}
                uploadedFiles={uploadedFiles}
                onRemoveFile={handleRemoveFile}
              />
            </Form.Item>

            <Form.Item
              name="shouldShareLogs"
              valuePropName="checked"
              initialValue={true}
            >
              <Checkbox>
                <CheckboxLabel />
              </Checkbox>
            </Form.Item>

            <Text className="text-xs text-neutral-tertiary">
              By clicking “Submit Issue”, you agree to share all the information
              submitted in this form, so the support team can review your issue
              and respond. For more details, check the{' '}
              <a onClick={() => termsAndConditionsWindow?.show?.()}>
                Pearl Terms
              </a>
              .
            </Text>
          </Form>
        </>
      }
      footer={
        <Flex justify="end" gap={12}>
          <Button onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            form={formId}
            loading={isSubmitting}
          >
            Submit Issue
          </Button>
        </Flex>
      }
    />
  );
};
