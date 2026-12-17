import axios, { type InternalAxiosRequestConfig } from "axios";
import { toApiError } from "./api-error";

/**
 * Browser HTTP client. Requests hit the Next.js BFF proxy (`/api/backend/*`),
 * which attaches the httpOnly access token and forwards to Spring Boot.
 * JavaScript can never read the token itself.
 */
export const api = axios.create({
  baseURL: "/api/backend",
  headers: { Accept: "application/json" },
});

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let refreshPromise: Promise<void> | null = null;

/**
 * Ask the BFF to rotate the httpOnly token cookies. Concurrent callers share
 * one request so the backend's single-use refresh token is never replayed.
 */
export function refreshSession(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Session refresh failed");
        }
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function isAuthEndpoint(url: string | undefined): boolean {
  return Boolean(url?.startsWith("/auth/"));
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const config = error.config as RetriableConfig | undefined;

      if (
        error.response?.status === 401 &&
        config &&
        !config._retry &&
        !isAuthEndpoint(config.url)
      ) {
        config._retry = true;
        try {
          await refreshSession();
          return await api.request(config);
        } catch {
          return Promise.reject(toApiError(error));
        }
      }
    }

    return Promise.reject(toApiError(error));
  },
);
