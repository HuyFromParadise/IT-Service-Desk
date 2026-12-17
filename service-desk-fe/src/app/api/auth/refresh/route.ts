import { NextResponse, type NextRequest } from "next/server";
import {
  clearSessionCookies,
  setSessionCookies,
  wantsPersistentSession,
} from "@/lib/server/cookies";
import { refreshTokens } from "@/lib/server/refresh";
import { SESSION_COOKIES } from "@/lib/session";

export async function POST(request: NextRequest) {
  const currentRefresh = request.cookies.get(SESSION_COOKIES.refresh)?.value;
  if (!currentRefresh) {
    return NextResponse.json(
      { message: "Not authenticated" },
      { status: 401 },
    );
  }

  const tokens = await refreshTokens(currentRefresh);
  if (!tokens) {
    const response = NextResponse.json(
      { message: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
    clearSessionCookies(response);
    return response;
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  setSessionCookies(response, tokens, {
    remember: wantsPersistentSession(request),
  });
  return response;
}
