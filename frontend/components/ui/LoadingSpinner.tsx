import { TbLoader2 } from 'react-icons/tb';
import styled, { keyframes } from 'styled-components';

import { COLOR } from '@/constants';

const spin = keyframes`
  100% {
    transform: rotate(360deg);
  }
`;

const Spinner = styled.span`
  display: inline-flex;
  /* Centred, so the icon turns on its centre in a larger box antd gives a Spin indicator. */
  align-items: center;
  justify-content: center;
  animation: ${spin} 1s linear infinite;

  /* Removes the inline baseline gap under the icon. */
  svg {
    display: block;
  }
`;

type LoadingSpinnerProps = {
  size?: number;
  color?: string;
  /** Set by antd when the spinner is a Spin indicator. */
  className?: string;
};

export const LoadingSpinner = ({
  size = 20,
  color = COLOR.TEXT_NEUTRAL_TERTIARY,
  className,
}: LoadingSpinnerProps) => (
  <Spinner role="status" aria-label="Loading" className={className}>
    <TbLoader2 size={size} color={color} />
  </Spinner>
);
