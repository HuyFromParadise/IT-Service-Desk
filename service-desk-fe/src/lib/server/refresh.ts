import type { AuthResponse } from "@/types/api";

/** Server-only base URL of the Spring Boot API. */
export function getBackendBaseUrl(): string {
  const url =
    process.env.BACKEND_URL ??
    process.env.NEXT_PUBLIC_BACKEND_URL ??
    "http://localhost:8080";
  return url.replace(/\/$/, "");
}

const inFlightRefreshes = new Map<string, Promise<AuthResponse | null>>();

async function callBackendRefresh(
  refreshToken: string,
): Promise<AuthResponse | null> {
  try {
    const response = await fetch(`${getBackendBaseUrl()}/api/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (!response.ok) return null;

    const data = (await response.json()) as Partial<AuthResponse>;
    if (
      typeof data.accessToken !== "string" ||
      typeof data.refreshToken !== "string"
    ) {
      return null;
    }
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      tokenType:
        typeof data.tokenType === "string" ? data.tokenType : "Bearer",
      expiresIn: typeof data.expiresIn === "number" ? data.expiresIn : 900,
    };
  } catch {
    return null;
  }
}

/**
 * Rotate a refresh token. Backend refresh tokens are single-use and reuse
 * revokes the whole family, so concurrent callers in this server process
 * share one request.
 */
export function refreshTokens(
  refreshToken: string,
): Promise<AuthResponse | null> {
  if (!refreshToken) return Promise.resolve(null);

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) return existing;

  const promise = callBackendRefresh(refreshToken).finally(() => {
    if (inFlightRefreshes.get(refreshToken) === promise) {
      inFlightRefreshes.delete(refreshToken);
    }
  });
  inFlightRefreshes.set(refreshToken, promise);
  return promise;
}
