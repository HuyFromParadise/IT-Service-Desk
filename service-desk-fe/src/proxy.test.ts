import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy as middleware } from "./proxy";

function makeToken(payload: Record<string, unknown>): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

const FUTURE_EXP = Math.floor(Date.now() / 1000) + 900;
const PAST_EXP = Math.floor(Date.now() / 1000) - 900;

function cookie(roles: string[], options: { exp?: number; active?: string; refresh?: boolean } = {}) {
  const parts = [
    `sd_access=${makeToken({ sub: "u@company.com", userId: 1, roles, exp: options.exp ?? FUTURE_EXP })}`,
  ];
  if (options.active) parts.push(`sd_active_role=${options.active}`);
  if (options.refresh) parts.push("sd_refresh=refresh-token");
  return parts.join("; ");
}

function request(path: string, cookieHeader?: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
  });
}

function isNext(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

describe("middleware", () => {
  it("redirects unauthenticated visitors to login with the original path", () => {
    const response = middleware(request("/admin/users"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/admin/users");
  });

  it("redirects a role mismatch to /forbidden", () => {
    const response = middleware(
      request("/admin/users", cookie(["ROLE_EMPLOYEE"])),
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/forbidden",
    );
  });

  it("lets the matching role through", () => {
    expect(
      isNext(middleware(request("/admin/users", cookie(["ROLE_ADMIN"])))),
    ).toBe(true);
    expect(
      isNext(
        middleware(request("/employee/my-requests", cookie(["ROLE_EMPLOYEE"]))),
      ),
    ).toBe(true);
  });

  it("rejects expired access tokens when no refresh cookie is present", () => {
    const response = middleware(
      request("/employee/dashboard", cookie(["ROLE_EMPLOYEE"], { exp: PAST_EXP })),
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
  });

  it("lets requests through with an expired access token but a refresh cookie", () => {
    const response = middleware(
      request(
        "/employee/dashboard",
        cookie(["ROLE_EMPLOYEE"], { exp: PAST_EXP, refresh: true }),
      ),
    );

    expect(isNext(response)).toBe(true);
  });

  it("honors the active-role cookie for multi-role users", () => {
    const header = cookie(["ROLE_ADMIN", "ROLE_AGENT"], { active: "AGENT" });

    expect(
      new URL(
        middleware(request("/admin/users", header)).headers.get("location")!,
      ).pathname,
    ).toBe("/forbidden");
    expect(isNext(middleware(request("/agent/queue", header)))).toBe(true);
  });

  it("routes the root path to the role dashboard, or login when signed out", () => {
    const authed = middleware(request("/", cookie(["ROLE_MANAGER"])));
    expect(authed.status).toBe(307);
    expect(new URL(authed.headers.get("location")!).pathname).toBe(
      "/manager/dashboard",
    );

    const anon = middleware(request("/"));
    expect(new URL(anon.headers.get("location")!).pathname).toBe("/login");
  });

  it("passes public paths through untouched", () => {
    expect(isNext(middleware(request("/login")))).toBe(true);
    expect(isNext(middleware(request("/forbidden")))).toBe(true);
    expect(isNext(middleware(request("/dev/components")))).toBe(true);
  });
});
