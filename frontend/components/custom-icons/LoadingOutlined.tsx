import { SVGProps } from 'react';
import styled, { keyframes } from 'styled-components';

const spinArc = keyframes`
  100% {
    transform: rotate(360deg);
  }
`;

const SpinnerArc = styled.g`
  transform-origin: 40px 40px;
  animation: ${spinArc} 1s linear infinite;
`;

type LoadingOutlinedProps = Pick<
  SVGProps<SVGSVGElement>,
  'role' | 'aria-label'
>;

// Takes only the ARIA props: antd's Spin clones its indicator with a size class that would shrink the 80 px icon.
export const LoadingOutlined = ({
  role,
  'aria-label': ariaLabel,
}: LoadingOutlinedProps) => (
  <svg
    role={role}
    aria-label={ariaLabel}
    width="80"
    height="80"
    viewBox="0 0 80 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle
      opacity="0.1"
      cx="40"
      cy="40"
      r="39.5"
      fill="#617084"
      fillOpacity="0.2"
      stroke="#617084"
    />
    <circle
      opacity="0.2"
      cx="40"
      cy="40"
      r="31.5"
      fill="#617084"
      fillOpacity="0.2"
      stroke="#617084"
    />
    <circle
      opacity="0.3"
      cx="40"
      cy="40"
      r="23.5"
      fill="#617084"
      fillOpacity="0.2"
      stroke="#617084"
    />
    <SpinnerArc>
      <path
        d="M40 26.667C40.7364 26.667 41.3328 27.2634 41.3328 27.9998C41.3328 28.7362 40.7364 29.3326 40 29.3326C37.8903 29.3326 35.8276 29.959 34.0734 31.1311C32.3195 32.3031 30.9526 33.9696 30.1453 35.9186C29.3382 37.8675 29.1275 40.0121 29.5391 42.0811C29.9507 44.15 30.9662 46.0503 32.4578 47.542C33.9495 49.0336 35.8498 50.0491 37.9187 50.4607C39.9877 50.8723 42.1323 50.6616 44.0812 49.8545C46.0302 49.0472 47.6967 47.6803 48.8687 45.9264C50.0408 44.1722 50.6672 42.1095 50.6672 39.9998C50.6672 39.2634 51.2636 38.667 52 38.667C52.7364 38.667 53.3328 39.2634 53.3328 39.9998C53.3328 42.6369 52.551 45.215 51.0859 47.4076C49.621 49.6 47.5392 51.3094 45.1031 52.3186C42.6668 53.3277 39.9848 53.5908 37.3984 53.0764C34.8122 52.5618 32.4365 51.2925 30.5719 49.4279C28.7073 47.5633 27.438 45.1876 26.9234 42.6014C26.409 40.015 26.6721 37.333 27.6812 34.8967C28.6904 32.4606 30.3998 30.3789 32.5922 28.9139C34.7848 27.4488 37.3629 26.667 40 26.667Z"
        fill="#617084"
      />
    </SpinnerArc>
  </svg>
);
