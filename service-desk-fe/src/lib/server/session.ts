import { cookies } from "next/headers";
import { decodeJwtPayload } from "@/lib/jwt";
import { SESSION_COOKIES, buildSession, type Session } from "@/lib/session";

/**
 * Session claims for Server Components. These claims are only routing hints;
 * every backend call is still authorized by Spring Boot.
 */
export async function getSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(SESSION_COOKIES.access)?.value;
  if (!accessToken) return null;

  const claims = decodeJwtPayload(accessToken);
  if (!claims) return null;

  return buildSession(
    claims,
    cookieStore.get(SESSION_COOKIES.activeRole)?.value ?? null,
  );
}
