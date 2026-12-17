import { NextResponse, type NextRequest } from "next/server";
import { proxyErrorResponse, upstreamUnavailable } from "@/lib/server/backend";
import {
  clearSessionCookies,
  setSessionCookies,
  wantsPersistentSession,
  type SessionTokens,
} from "@/lib/server/cookies";
import { getBackendBaseUrl, refreshTokens } from "@/lib/server/refresh";
import { SESSION_COOKIES } from "@/lib/session";
import type { UserResponse } from "@/types/api";

function fetchMe(accessToken: string): Promise<Response> {
  return fetch(`${getBackendBaseUrl()}/api/auth/me`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });
}

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get(SESSION_COOKIES.access)?.value;
  const refreshToken = request.cookies.get(SESSION_COOKIES.refresh)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { message: "Not authenticated" },
      { status: 401 },
    );
  }

  let rotated: SessionTokens | null = null;
  let token = accessToken;

  try {
    if (!token && refreshToken) {
      rotated = await refreshTokens(refreshToken);
      if (!rotated) {
        const response = NextResponse.json(
          { message: "Your session has expired. Please sign in again." },
          { status: 401 },
        );
        clearSessionCookies(response);
        return response;
      }
      token = rotated.accessToken;
    }

    let meResponse = await fetchMe(token as string);

    if (meResponse.status === 401 && refreshToken) {
      const refreshed = await refreshTokens(refreshToken);
      if (!refreshed) {
        const response = NextResponse.json(
          { message: "Your session has expired. Please sign in again." },
          { status: 401 },
        );
        clearSessionCookies(response);
        return response;
      }
      rotated = refreshed;
      meResponse = await fetchMe(refreshed.accessToken);
    }

    if (!meResponse.ok) return proxyErrorResponse(meResponse);

    const user = (await meResponse.json()) as UserResponse;
    const response = NextResponse.json(user, { status: 200 });
    if (rotated) {
      setSessionCookies(response, rotated, {
        remember: wantsPersistentSession(request),
      });
    }
    return response;
  } catch {
    return upstreamUnavailable();
  }
}
