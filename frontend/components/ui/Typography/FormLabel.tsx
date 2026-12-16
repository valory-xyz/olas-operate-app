import { Typography } from 'antd';
import { ReactNode } from 'react';

const { Text } = Typography;

export const FormLabel = ({ children }: { children: ReactNode }) => (
  <Text className="text-neutral-secondary text-sm">{children}</Text>
);
