import { Flex, Typography } from 'antd';
import { LuGlobeLock } from 'react-icons/lu';
import { styled } from 'styled-components';

import { EmptyIconTile } from '@/components/ui';
import { COLOR, GEO_ELIGIBILITY_DOCS_URL } from '@/constants';

const { Title, Text, Link } = Typography;

const IconTile = styled(EmptyIconTile)`
  background-color: ${COLOR.WHITE};
  background-size: 64px 64px;
`;

export const RestrictedRegion = () => {
  return (
    <Flex
      vertical
      align="center"
      justify="center"
      gap={16}
      className="p-24 text-center"
    >
      <IconTile>
        <LuGlobeLock size={32} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
      </IconTile>
      <Title level={5} className="m-0">
        Agent Unavailable
      </Title>
      <Text className="text-neutral-tertiary">
        Trading with the Polymarket Prediction Agent isn’t available in your
        region. If you’re using a VPN, turn it off and try again.
      </Text>
      <Link
        target="_blank"
        rel="noopener noreferrer"
        href={GEO_ELIGIBILITY_DOCS_URL}
      >
        Learn about regional availability
      </Link>
    </Flex>
  );
};
