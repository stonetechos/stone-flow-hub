import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { AppError } from "@/lib/errors";
import { LoadingBlock } from "@/components/layout/States";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // 60-second staleTime ensures instantaneous (0ms) in-memory tab switching
        // across the entire software, eliminating full-screen spinners and network refetch storms.
        // Explicit invalidations via query-invalidation.ts keep mutations fresh.
        staleTime: 60_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        // Refetch active queries when the browser regains connectivity after an interruption
        refetchOnReconnect: true,
        // Distinguish transient network failures (worth one retry) from deterministic errors (AppError).
        retry: (failureCount, error) => {
          if (error instanceof AppError) return false;
          return failureCount < 1;
        },
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: false,
    defaultPreloadStaleTime: 60_000,
    // 1000ms delay ensures fast tab switches never flash a full-page loading block
    defaultPendingMs: 1000,
    defaultPendingComponent: () => <LoadingBlock />,
  });

  return router;
};
