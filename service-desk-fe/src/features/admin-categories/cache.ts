import type { QueryClient } from "@tanstack/react-query";

/**
 * Category names and active state are embedded in ticket lists/details and
 * dashboards, so invalidate every consumer after a create, edit or status
 * change.
 */
export const RELATED_CATEGORY_QUERIES = [
  ["categories"],
  ["tickets"],
  ["ticket-detail"],
  ["my-requests"],
  ["dashboard", "admin"],
  ["dashboard", "manager"],
  ["reports"],
  ["audit-logs"],
] as const;

export function invalidateCategoryCaches(queryClient: QueryClient): void {
  for (const queryKey of RELATED_CATEGORY_QUERIES) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
