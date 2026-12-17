import { NextResponse, type NextRequest } from "next/server";
import {
  clearSessionCookies,
  setSessionCookies,
  wantsPersistentSession,
} from "@/lib/server/cookies";
import { getBackendBaseUrl, refreshTokens } from "@/lib/server/refresh";
import { SESSION_COOKIES } from "@/lib/session";
import type { AuthResponse } from "@/types/api";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-type",
  "if-none-match",
];

const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "content-disposition",
  "cache-control",
  "etag",
];

function unauthenticated(): NextResponse {
  const response = NextResponse.json(
    { message: "Not authenticated" },
    { status: 401 },
  );
  clearSessionCookies(response);
  return response;
}

function buildUpstreamResponse(
  upstream: Response,
  rotated: AuthResponse | null,
  request: NextRequest,
): NextResponse {
  const response = new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
  });

  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) response.headers.set(name, value);
  }

  if (rotated) {
    setSessionCookies(response, rotated, {
      remember: wantsPersistentSession(request),
    });
  }

  return response;
}

async function proxyRequest(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const { path } = await context.params;
  const targetPath = `/api/${path.map((segment) => encodeURIComponent(segment)).join("/")}`;
  const targetUrl = `${getBackendBaseUrl()}${targetPath}${request.nextUrl.search}`;

  const accessToken = request.cookies.get(SESSION_COOKIES.access)?.value;
  const refreshToken = request.cookies.get(SESSION_COOKIES.refresh)?.value;

  if (!accessToken && !refreshToken) return unauthenticated();

  let rotated: AuthResponse | null = null;
  let token = accessToken;

  try {
    if (!token && refreshToken) {
      rotated = await refreshTokens(refreshToken);
      if (!rotated) return unauthenticated();
      token = rotated.accessToken;
    }

    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();

    const send = async (bearer: string): Promise<Response> => {
      const headers = new Headers();
      for (const name of FORWARDED_REQUEST_HEADERS) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
      }
      headers.set("Authorization", `Bearer ${bearer}`);

      return fetch(targetUrl, {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        redirect: "manual",
      });
    };

    let upstream = await send(token as string);

    if (upstream.status === 401 && refreshToken) {
      const refreshed = await refreshTokens(refreshToken);
      if (!refreshed) return unauthenticated();
      rotated = refreshed;
      upstream = await send(refreshed.accessToken);
    }

    return buildUpstreamResponse(upstream, rotated, request);
  } catch {
    if (rotated) {
      // Keep the rotated pair even though the upstream call failed.
      const response = NextResponse.json(
        { message: "Unable to reach the service. Please try again." },
        { status: 502 },
      );
      setSessionCookies(response, rotated, {
        remember: wantsPersistentSession(request),
      });
      return response;
    }
    return NextResponse.json(
      { message: "Unable to reach the service. Please try again." },
      { status: 502 },
    );
  }
}

export function GET(request: NextRequest, context: RouteContext) {
  return proxyRequest(request, context);
}

export function POST(request: NextRequest, context: RouteContext) {
  return proxyRequest(request, context);
}

export function PUT(request: NextRequest, context: RouteContext) {
  return proxyRequest(request, context);
}

export function PATCH(request: NextRequest, context: RouteContext) {
  return proxyRequest(request, context);
}

export function DELETE(request: NextRequest, context: RouteContext) {
  return proxyRequest(request, context);
}
