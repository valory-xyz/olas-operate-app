import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { createElement, PropsWithChildren } from 'react';

/** Creates a QueryClient configured for testing (no retries, no GC caching). */
export const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });

/** Creates a wrapper component that provides a fresh QueryClient. */
export const createQueryClientWrapper = () => {
  const queryClient = createTestQueryClient();
  const QueryClientWrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return QueryClientWrapper;
};

/** Lets a query's answer reach its readers: React Query notifies them in a later task. */
export const flushCacheNotifications = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
