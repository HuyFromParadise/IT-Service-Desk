import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookies } from "@/lib/server/cookies";
import { getBackendBaseUrl } from "@/lib/server/refresh";
import { SESSION_COOKIES } from "@/lib/session";

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(SESSION_COOKIES.refresh)?.value;

  if (refreshToken) {
    try {
      await fetch(`${getBackendBaseUrl()}/api/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      });
    } catch {
      // Best effort: local cookies are cleared even if Spring is unreachable.
    }
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookies(response);
  return response;
}
