import type { QueryClient } from "@tanstack/react-query";

/** Placeholder for symmetry; audit logs are read-only and not mutated by the UI. */
export const AUDIT_LOGS_QUERY_KEY = ["audit-logs"] as const;

export function invalidateAuditLogCaches(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: AUDIT_LOGS_QUERY_KEY });
}
