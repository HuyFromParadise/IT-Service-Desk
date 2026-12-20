import type { QueryClient } from "@tanstack/react-query";

const RELATED_DEPARTMENT_QUERIES: ReadonlyArray<readonly string[]> = [
  ["departments"],
  ["department"],
  ["admin-users"],
  ["admin-user"],
  ["users", "admin"],
  ["dashboard", "admin"],
  ["dashboard", "manager"],
  ["manager", "department-agent-roster"],
  ["tickets", "admin"],
  ["tickets", "manager", "department"],
  ["categories"],
  ["ticket-detail"],
  ["audit-logs"],
];

/** Invalidate every cache affected by creating/editing a department. */
export function invalidateDepartmentCaches(queryClient: QueryClient): void {
  for (const queryKey of RELATED_DEPARTMENT_QUERIES) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
