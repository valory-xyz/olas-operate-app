import { QueryKey, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/** A boolean one component publishes and others read, shared through the query cache. */
export const useQueryCacheFlag = (queryKey: QueryKey) => {
  const queryClient = useQueryClient();

  const { data: flag } = useQuery<boolean>({
    queryKey,
    // Never fetched — only written by `setFlag`.
    queryFn: () => false,
    enabled: false,
    initialData: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const setFlag = useCallback(
    (value: boolean) => queryClient.setQueryData(queryKey, value),
    [queryClient, queryKey],
  );

  return [flag, setFlag] as const;
};
