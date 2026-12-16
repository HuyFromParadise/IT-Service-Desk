import { QueryClient } from "@tanstack/react-query";
import type { NormalizedApiError } from "./api-error";

/**
 * Retry transient failures (5xx / network) twice, never client errors.
 * `error` is the normalized error produced by the axios response interceptor.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;

  const status = (error as Partial<NormalizedApiError> | null)?.status ?? 0;
  return status === 0 || status >= 500;
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: shouldRetryQuery,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
