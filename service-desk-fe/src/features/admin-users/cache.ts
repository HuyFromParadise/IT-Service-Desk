import type { QueryClient } from "@tanstack/react-query";

const RELATED_USER_QUERIES: ReadonlyArray<readonly string[]> = [
  ["admin-users"],
  ["admin-user"],
  ["audit-logs"],
  ["users", "admin"],
  ["dashboard", "admin"],
  ["dashboard", "manager"],
  ["manager", "department-agent-roster"],
];

/** Invalidate every cache whose data can change when a user is created/edited. */
export function invalidateUserCaches(queryClient: QueryClient): void {
  for (const queryKey of RELATED_USER_QUERIES) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
