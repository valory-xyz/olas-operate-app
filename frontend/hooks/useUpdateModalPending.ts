import { REACT_QUERY_KEYS } from '@/constants';

import { useQueryCacheFlag } from './useQueryCacheFlag';

/** Whether "Update Available" is open or about to open, published by `useAutoOpenUpdateModal`. */
export const useUpdateModalPending = () => {
  const [isUpdateModalPending, setUpdateModalPending] = useQueryCacheFlag(
    REACT_QUERY_KEYS.UPDATE_MODAL_PENDING_KEY,
  );

  return { isUpdateModalPending, setUpdateModalPending };
};
