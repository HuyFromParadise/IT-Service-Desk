import { NextResponse, type NextRequest } from "next/server";
import { decodeJwtPayload, isTokenExpired } from "@/lib/jwt";
import {
  canAccessPath,
  defaultRouteFor,
} from "@/lib/permissions";
import { SESSION_COOKIES, sessionFromAccessToken } from "@/lib/session";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/forbidden",
  // Development-only component gallery; the page 404s in production.
  "/dev",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );
}

function loginRedirect(request: NextRequest, nextPath: string) {
  const url = new URL("/login", request.url);
  if (nextPath !== "/") {
    url.searchParams.set("next", nextPath);
  }
  return NextResponse.redirect(url);
}

/**
 * Edge/Node route guard. This is an optimistic UX check only: Spring Boot
 * remains the authority for every API call. Expired access tokens are let
 * through when a refresh cookie exists so the BFF can rotate it on the first
 * API request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get(SESSION_COOKIES.access)?.value;
  const hasRefresh = Boolean(
    request.cookies.get(SESSION_COOKIES.refresh)?.value,
  );
  const activeRoleCookie = request.cookies.get(
    SESSION_COOKIES.activeRole,
  )?.value;
  const session = sessionFromAccessToken(accessToken, activeRoleCookie);
  const claims = accessToken ? decodeJwtPayload(accessToken) : null;
  const expired = claims ? isTokenExpired(claims) : true;

  if (!session || (expired && !hasRefresh)) {
    return loginRedirect(request, pathname + search);
  }

  if (pathname === "/") {
    return NextResponse.redirect(
      new URL(defaultRouteFor(session.activeRole), request.url),
    );
  }

  if (!canAccessPath(session.roles, pathname, session.activeRole)) {
    return NextResponse.redirect(new URL("/forbidden", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
