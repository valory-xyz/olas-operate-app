import { Button, Input } from 'antd';
import { TbCopy } from 'react-icons/tb';
import styled from 'styled-components';

import { COPY_ADDRESS_FAILED_MESSAGE } from '@/constants';
import { useMessageApi } from '@/context/MessageProvider';
import { Address } from '@/types/Address';
import { copyToClipboard } from '@/utils';

// Keeps the suffix button inside a default-height input.
const CopyButton = styled(Button)`
  &&&& {
    width: 24px;
    min-width: 24px;
    height: 24px;
  }
`;

type AddressBoxProps = {
  address: Address;
  /** Smaller text, for narrow columns. Off by default. */
  isCompact?: boolean;
};

export const AddressBox = ({ address, isCompact = false }: AddressBoxProps) => {
  const message = useMessageApi();

  const handleCopy = () => {
    copyToClipboard(address)
      .then(() => message.success('Address copied!'))
      .catch(() => message.error(COPY_ADDRESS_FAILED_MESSAGE));
  };

  return (
    <Input
      readOnly
      value={address}
      className={isCompact ? 'text-sm' : undefined}
      suffix={
        <CopyButton
          type="text"
          size="small"
          aria-label="Copy address"
          icon={<TbCopy />}
          onClick={handleCopy}
        />
      }
    />
  );
};
