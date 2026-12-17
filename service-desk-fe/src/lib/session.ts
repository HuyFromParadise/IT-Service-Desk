import { decodeJwtPayload, type JwtClaims } from "./jwt";
import {
  resolveActiveRole,
  toAppRoles,
  type AppRole,
} from "./permissions";

export const SESSION_COOKIES = {
  access: "sd_access",
  refresh: "sd_refresh",
  activeRole: "sd_active_role",
  remember: "sd_remember",
} as const;

export interface Session {
  userId: number | null;
  email: string;
  roles: AppRole[];
  activeRole: AppRole;
  /** Access-token expiry in epoch milliseconds, or null when unknown. */
  expiresAt: number | null;
}

export function buildSession(
  claims: JwtClaims,
  activeRoleCookie?: string | null,
): Session | null {
  if (typeof claims.sub !== "string" || claims.sub.length === 0) return null;

  const rawRoles = Array.isArray(claims.roles)
    ? claims.roles.filter((role): role is string => typeof role === "string")
    : [];
  const roles = toAppRoles(rawRoles);

  return {
    userId: typeof claims.userId === "number" ? claims.userId : null,
    email: claims.sub,
    roles,
    activeRole: resolveActiveRole(roles, activeRoleCookie),
    expiresAt: typeof claims.exp === "number" ? claims.exp * 1000 : null,
  };
}

/** Build a session from the access-token claims held in a request. */
export function sessionFromAccessToken(
  accessToken: string | undefined,
  activeRoleCookie?: string | null,
): Session | null {
  if (!accessToken) return null;
  const claims = decodeJwtPayload(accessToken);
  if (!claims) return null;
  return buildSession(claims, activeRoleCookie);
}
