import type { NextResponse } from "next/server";
import { SESSION_COOKIES } from "@/lib/session";

/** 30 days — mirrors `jwt.refresh-token-expiration-ms` in Spring Boot. */
export const REMEMBER_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

function options(httpOnly: boolean, maxAge?: number) {
  return {
    httpOnly,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

/**
 * Store the token pair in httpOnly cookies. When `remember` is false both
 * cookies are session cookies so closing the browser signs the user out.
 */
export function setSessionCookies(
  response: NextResponse,
  tokens: SessionTokens,
  { remember }: { remember: boolean },
): void {
  const maxAge = remember ? REMEMBER_MAX_AGE_SECONDS : undefined;
  response.cookies.set(
    SESSION_COOKIES.access,
    tokens.accessToken,
    options(true, maxAge),
  );
  response.cookies.set(
    SESSION_COOKIES.refresh,
    tokens.refreshToken,
    options(true, maxAge),
  );
  response.cookies.set(
    SESSION_COOKIES.remember,
    remember ? "1" : "",
    options(true, remember ? REMEMBER_MAX_AGE_SECONDS : 0),
  );
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIES.access, "", options(true, 0));
  response.cookies.set(SESSION_COOKIES.refresh, "", options(true, 0));
  response.cookies.set(SESSION_COOKIES.remember, "", options(true, 0));
  response.cookies.set(SESSION_COOKIES.activeRole, "", options(false, 0));
}

/** Clear only the preferred UI area when a new user signs in. */
export function clearActiveRoleCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIES.activeRole, "", options(false, 0));
}

export function wantsPersistentSession(request: {
  cookies: { get: (name: string) => { value: string } | undefined };
}): boolean {
  return request.cookies.get(SESSION_COOKIES.remember)?.value === "1";
}
