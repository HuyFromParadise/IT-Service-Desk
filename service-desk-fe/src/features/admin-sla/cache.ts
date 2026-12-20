import type { QueryClient } from "@tanstack/react-query";

/**
 * SLA policies drive ticket deadlines, dashboards, reports and dynamic SLA
 * warnings. Invalidate every consumer after a policy save or status change.
 * Audit logs are read-only, but invalidate them in case the backend starts
 * recording SLA policy mutations.
 */
export const RELATED_SLA_QUERIES = [
  ["sla"],
  ["tickets"],
  ["ticket-detail"],
  ["my-requests"],
  ["dashboard", "admin"],
  ["dashboard", "manager"],
  ["reports"],
  ["audit-logs"],
] as const;

export function invalidateSlaCaches(queryClient: QueryClient): void {
  for (const queryKey of RELATED_SLA_QUERIES) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
