export const APP_ROLES = ["ADMIN", "MANAGER", "AGENT", "EMPLOYEE"] as const;

export type AppRole = (typeof APP_ROLES)[number];

const ROLE_PRIORITY: Record<AppRole, number> = {
  ADMIN: 4,
  MANAGER: 3,
  AGENT: 2,
  EMPLOYEE: 1,
};

const ROLE_HOME: Record<AppRole, string> = {
  ADMIN: "/admin/dashboard",
  MANAGER: "/manager/dashboard",
  AGENT: "/agent/dashboard",
  EMPLOYEE: "/employee/dashboard",
};

const AREA_ROLE: Record<string, AppRole> = {
  admin: "ADMIN",
  manager: "MANAGER",
  agent: "AGENT",
  employee: "EMPLOYEE",
};

function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value);
}

/** Normalize backend role strings (ROLE_ADMIN, ROLE_USER, ...) into app roles. */
export function toAppRoles(roles: readonly string[]): AppRole[] {
  const normalized = roles
    .map((role) => role.replace(/^ROLE_/, "").trim().toUpperCase())
    .map((role) => (role === "USER" ? "EMPLOYEE" : role))
    .filter(isAppRole);

  return [...new Set(normalized)].sort(
    (left, right) => ROLE_PRIORITY[right] - ROLE_PRIORITY[left],
  );
}

/** Highest-privilege role, used as the default active role. */
export function primaryRole(roles: readonly string[]): AppRole {
  return toAppRoles(roles)[0] ?? "EMPLOYEE";
}

export function defaultRouteFor(role: AppRole): string {
  return ROLE_HOME[role];
}

/** Resolve the active role from the cookie, falling back to the primary role. */
export function resolveActiveRole(
  roles: readonly string[],
  activeRole?: string | null,
): AppRole {
  const owned = toAppRoles(roles);
  if (activeRole && owned.includes(activeRole as AppRole)) {
    return activeRole as AppRole;
  }
  return owned[0] ?? "EMPLOYEE";
}

/**
 * Route-level authorization hint for middleware. The backend remains the
 * authority for every data operation; this only prevents rendering a UI area
 * the active role does not own.
 */
export function canAccessPath(
  roles: readonly string[],
  pathname: string,
  activeRole?: string | null,
): boolean {
  const area = pathname.split("?")[0].split("/")[1] ?? "";
  const requiredRole = AREA_ROLE[area];
  if (!requiredRole) return true;

  return resolveActiveRole(roles, activeRole) === requiredRole;
}

const AUTH_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/forbidden",
];

/** Accept only same-origin, non-auth paths for post-login redirects. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  if (next.includes("\\")) return null;
  const pathname = next.split("?")[0];
  if (AUTH_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return null;
  }
  return next;
}

/** Where to send a user after login: safe `next` if permitted, else role home. */
export function postLoginRoute(
  roles: readonly string[],
  next?: string | null,
): string {
  const owned = toAppRoles(roles);
  const primary = owned[0] ?? "EMPLOYEE";
  const safe = safeNextPath(next);
  if (safe && canAccessPath(owned, safe, primary)) return safe;
  return defaultRouteFor(primary);
}
