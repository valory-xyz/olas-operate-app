import { CSSProperties } from 'styled-components';

export const cardStyles: CSSProperties = {
  width: 552,
  margin: '0 auto',
} as const;

export const narrowCardStyles: CSSProperties = {
  ...cardStyles,
  width: 516,
} as const;
