import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GET,
  POST,
} from "./[...path]/route";

const USER = {
  id: 1,
  fullName: "Agent",
  email: "agent@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function context(path: string[]) {
  return { params: Promise.resolve({ path }) };
}

function request(
  path: string,
  init: { method?: string; cookie?: string; headers?: Record<string, string>; body?: string } = {},
): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers: {
      ...(init.headers ?? {}),
      ...(init.cookie ? { cookie: init.cookie } : {}),
    },
    body: init.body,
  });
}

describe("/api/backend proxy", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects requests without a session cookie", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(request("/api/backend/tickets"), context(["tickets"]));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards path, query and body with the cookie bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ content: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      request("/api/backend/tickets?draft=true", {
        method: "POST",
        cookie: "sd_access=access-token-1",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer attacker-token",
        },
        body: JSON.stringify({ title: "Printer down" }),
      }),
      context(["tickets"]),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ content: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/tickets?draft=true");
    expect(init.method).toBe("POST");
    expect(init.headers.get("Authorization")).toBe("Bearer access-token-1");
    expect(init.headers.get("Content-Type")).toBe("application/json");
    expect(new TextDecoder().decode(init.body)).toBe(
      JSON.stringify({ title: "Printer down" }),
    );
  });

  it("refreshes once on 401, retries and returns rotated cookies", async () => {
    const rotated = {
      accessToken: "access-token-2",
      refreshToken: "refresh-token-2",
      tokenType: "Bearer",
      expiresIn: 900,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "expired" }, 401))
      .mockResolvedValueOnce(json(rotated))
      .mockResolvedValueOnce(json(USER));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      request("/api/backend/auth/me", {
        cookie: "sd_access=access-token-1; sd_refresh=refresh-token-1",
      }),
      context(["auth", "me"]),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(USER);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/auth/refresh",
    );
    expect(fetchMock.mock.calls[2][1].headers.get("Authorization")).toBe(
      "Bearer access-token-2",
    );
    expect(response.cookies.get("sd_access")?.value).toBe("access-token-2");
    expect(response.cookies.get("sd_refresh")?.value).toBe("refresh-token-2");
  });

  it("returns 401 and clears cookies when refresh fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "expired" }, 401))
      .mockResolvedValueOnce(json({ message: "revoked" }, 401));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      request("/api/backend/tickets", {
        cookie: "sd_access=access-token-1; sd_refresh=dead",
      }),
      context(["tickets"]),
    );

    expect(response.status).toBe(401);
    expect(response.cookies.get("sd_access")?.maxAge).toBe(0);
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(0);
  });

  it("returns 502 when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));

    const response = await GET(
      request("/api/backend/tickets", { cookie: "sd_access=access-token-1" }),
      context(["tickets"]),
    );

    expect(response.status).toBe(502);
  });
});
