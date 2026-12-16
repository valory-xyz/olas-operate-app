import { Button, Flex, message, Typography, Upload, UploadFile } from 'antd';
import { RcFile, UploadChangeParam } from 'antd/es/upload';
import { TbCloudUpload, TbPaperclip, TbTrash } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR } from '@/constants/colors';

import { formatFileSize } from './utils';

const { Text } = Typography;

const MAX_FILES = 5;
const MAX_FILE_SIZE_MB = 4.5;
const ACCEPTED_FILE_TYPES = [
  'image/*',
  'video/*',
  '.zip',
  'application/zip',
  'application/x-zip-compressed',
].join(',');

/**
 * Validate files before adding to the upload list.
 * - Returning Upload.LIST_IGNORE prevents the file from being added.
 * - Returning false allows adding.
 */
const beforeUpload = (
  file: RcFile,
  addedFileList: RcFile[],
  currentFileList: UploadFile[],
) => {
  const totalFiles = addedFileList.length + currentFileList.length;
  const fileSizeMB = file.size / 1024 / 1024;

  if (totalFiles > MAX_FILES) {
    message.error({ content: 'Too Many Files', key: 'max-files-error' });
    return Upload.LIST_IGNORE;
  }

  if (fileSizeMB > MAX_FILE_SIZE_MB) {
    message.error({ content: 'File Too Large', key: 'file-size-error' });
    return Upload.LIST_IGNORE;
  }

  return false;
};

// A CSS dashed border can't set its dash length, so the outline is drawn as an SVG.
const DASHED_OUTLINE = `<svg xmlns='http://www.w3.org/2000/svg' width='100%' height='100%'><rect width='100%' height='100%' fill='none' rx='10' ry='10' stroke='${COLOR.GRAY_3}' stroke-width='2' stroke-dasharray='6 4'/></svg>`;

// Double quotes: the SVG uses single ones, which encodeURIComponent keeps.
const DASHED_OUTLINE_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(DASHED_OUTLINE)}")`;

const DashedDragger = styled(Upload.Dragger)`
  /* Four classes, to beat antd's hover and drag-over border colour. */
  &&&& .ant-upload-drag {
    padding: 8px;
    border: 1px solid transparent;
    border-radius: 10px;
    background-color: ${COLOR.BACKGROUND};
    background-image: ${DASHED_OUTLINE_IMAGE};
    background-origin: border-box;
  }
`;

type FileUploadProps = {
  onChange?: (info: UploadChangeParam<UploadFile>) => void;
  fileList?: UploadFile[];
};
const FileUpload = ({ onChange, fileList }: FileUploadProps) => {
  return (
    <DashedDragger
      name="files"
      multiple
      accept={ACCEPTED_FILE_TYPES}
      beforeUpload={(file, addedFileList) =>
        beforeUpload(file, addedFileList, fileList || [])
      }
      showUploadList={false}
      onChange={onChange}
      fileList={fileList}
    >
      <Flex vertical gap={8} align="center" justify="center">
        <TbCloudUpload size={32} color={COLOR.PRIMARY} />
        <Text type="secondary" className="text-sm mt-8">
          Upload screenshots of the issue
        </Text>
        <Text className="text-neutral-tertiary text-xs">
          Max {MAX_FILES} files, {MAX_FILE_SIZE_MB}MB each.
        </Text>
      </Flex>
    </DashedDragger>
  );
};

const UploadedFilesList = ({
  uploadedFiles,
  onRemove,
}: {
  uploadedFiles: UploadFile[];
  onRemove?: (uid: string) => void;
}) => (
  <>
    {uploadedFiles.length > 0 && (
      <Flex vertical gap={8}>
        {uploadedFiles.map((file) => (
          <Flex
            key={file.uid}
            align="center"
            justify="space-between"
            className="pl-4"
          >
            <Flex align="center" gap={8}>
              <TbPaperclip size={16} />
              <Text className="text-sm text-primary">{file.name}</Text>
              <Text className="text-sm text-neutral-tertiary">
                ({formatFileSize(file.size)})
              </Text>
            </Flex>

            <Button
              type="text"
              danger
              size="small"
              aria-label={`Remove ${file.name}`}
              onClick={() => onRemove?.(file.uid)}
              icon={<TbTrash size={16} />}
            />
          </Flex>
        ))}
      </Flex>
    )}
  </>
);

type FileUploadWithListProps = {
  onChange?: (info: UploadChangeParam<UploadFile>) => void;
  multiple?: boolean;
  uploadedFiles?: UploadFile[];
  onRemoveFile?: (uid: string) => void;
};

export const FileUploadWithList = ({
  onChange,
  uploadedFiles = [],
  onRemoveFile,
}: FileUploadWithListProps) => {
  return (
    <Flex vertical gap={8}>
      <FileUpload onChange={onChange} fileList={uploadedFiles} />
      <UploadedFilesList
        uploadedFiles={uploadedFiles}
        onRemove={onRemoveFile}
      />
    </Flex>
  );
};
