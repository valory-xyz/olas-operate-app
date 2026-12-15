import { TbChevronDown } from 'react-icons/tb';

import { COLOR } from '@/constants';

/** Arrow of a closed Select field, passed as its `suffixIcon`. */
export const SelectChevron = () => (
  <TbChevronDown size={20} color={COLOR.TEXT_NEUTRAL_TERTIARY} />
);
