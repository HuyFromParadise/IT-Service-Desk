import { NextResponse, type NextRequest } from "next/server";
import { proxyErrorResponse, upstreamUnavailable } from "@/lib/server/backend";
import {
  clearActiveRoleCookie,
  setSessionCookies,
} from "@/lib/server/cookies";
import { getBackendBaseUrl } from "@/lib/server/refresh";
import type { AuthResponse, UserResponse } from "@/types/api";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json",
};

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown; rememberMe?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { message: "Invalid request body" },
      { status: 400 },
    );
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    return NextResponse.json(
      { message: "Email and password are required" },
      { status: 400 },
    );
  }

  try {
    const loginResponse = await fetch(`${getBackendBaseUrl()}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: body.email, password: body.password }),
      cache: "no-store",
    });

    if (!loginResponse.ok) return proxyErrorResponse(loginResponse);

    const tokens = (await loginResponse.json()) as Partial<AuthResponse>;
    if (
      typeof tokens.accessToken !== "string" ||
      typeof tokens.refreshToken !== "string"
    ) {
      return NextResponse.json(
        { message: "Unexpected authentication response" },
        { status: 502 },
      );
    }

    const meResponse = await fetch(`${getBackendBaseUrl()}/api/auth/me`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${tokens.accessToken}`,
      },
      cache: "no-store",
    });
    if (!meResponse.ok) return proxyErrorResponse(meResponse);

    const user = (await meResponse.json()) as UserResponse;

    const response = NextResponse.json(user, { status: 200 });
    setSessionCookies(
      response,
      {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      { remember: body.rememberMe === true },
    );
    clearActiveRoleCookie(response);
    return response;
  } catch {
    return upstreamUnavailable();
  }
}
