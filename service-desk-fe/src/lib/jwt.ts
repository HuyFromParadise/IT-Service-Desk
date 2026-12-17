export interface JwtClaims {
  sub?: string;
  userId?: number;
  roles?: unknown;
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

/**
 * Decode the payload of a JWT for UI routing hints. Does not verify the
 * signature — Spring Boot is the only authority for authorization decisions.
 */
export function decodeJwtPayload(token: string): JwtClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const encoded = parts[1];
  if (!encoded) return null;

  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as JwtClaims;
  } catch {
    return null;
  }
}

/** Tokens without an `exp` claim are treated as expired (fail closed). */
export function isTokenExpired(
  claims: JwtClaims,
  nowMs: number = Date.now(),
): boolean {
  if (typeof claims.exp !== "number") return true;
  return claims.exp * 1000 <= nowMs;
}
