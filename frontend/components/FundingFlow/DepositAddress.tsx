import { Button, Flex, Typography } from 'antd';
import { TbCopy } from 'react-icons/tb';
import styled from 'styled-components';

import { COLOR, COPY_ADDRESS_FAILED_MESSAGE } from '@/constants';
import { MiddlewareChain } from '@/constants/chains';
import { useMessageApi } from '@/context/MessageProvider';
import { Address } from '@/types/Address';
import { copyToClipboard } from '@/utils/copyToClipboard';

import { TokenIcon } from './styles';
import { getChainImage, getChainName } from './utils';

const { Text } = Typography;

const AddressBox = styled(Flex)`
  border: 1px solid ${COLOR.GRAY_3};
  border-radius: 10px;
  overflow: hidden;

  > * {
    padding: 8px 12px;
  }

  > :first-child {
    padding: 8px 12px 8px 8px;
  }
`;

const AddressText = styled(Text)`
  flex: 1;
  min-width: 0;
  background: ${COLOR.BACKGROUND};
  border-left: 1px solid ${COLOR.GRAY_3};
  border-right: 1px solid ${COLOR.GRAY_3};
`;

type DepositAddressProps = { chain: MiddlewareChain; address: Address };

export const DepositAddress = ({ chain, address }: DepositAddressProps) => {
  const message = useMessageApi();
  const chainName = getChainName(chain);

  const handleCopy = () => {
    copyToClipboard(address)
      .then(() => message.success('Address copied!'))
      .catch(() => message.error(COPY_ADDRESS_FAILED_MESSAGE));
  };

  return (
    <AddressBox align="center">
      <Flex gap={6} align="center">
        <TokenIcon src={getChainImage(chain)} alt={chainName} size={16} />
        <Text className="text-sm">{chainName}</Text>
      </Flex>
      <AddressText className="text-sm" ellipsis>
        {address}
      </AddressText>
      <Button
        type="text"
        size="small"
        icon={<TbCopy size={16} />}
        onClick={handleCopy}
      >
        Copy
      </Button>
    </AddressBox>
  );
};
