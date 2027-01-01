import { QueryClient, useQuery } from '@tanstack/react-query';
import type { Subject } from '@techconnect/contracts';
import { api } from './api';
import { read } from './marketplace-ui';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
    },
  },
});

export function useSubjectsQuery(userId?: string) {
  return useQuery({
    queryKey: ['subjects', userId ?? 'anon'],
    queryFn: () =>
      api.api.marketplace.subjects.$get().then((r) => read<Subject[]>(r)),
    enabled: Boolean(userId),
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}
