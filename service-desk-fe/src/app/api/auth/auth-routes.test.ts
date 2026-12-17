import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserResponse } from "@/types/api";
import { POST as loginRoute } from "./login/route";
import { POST as registerRoute } from "./register/route";
import { POST as refreshRoute } from "./refresh/route";
import { POST as logoutRoute } from "./logout/route";
import { GET as meRoute } from "./me/route";

const USER: UserResponse = {
  id: 5,
  fullName: "Nguyen Van A",
  email: "a@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

const TOKENS = {
  accessToken: "access-token-1",
  refreshToken: "refresh-token-1",
  tokenType: "Bearer",
  expiresIn: 900,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function post(path: string, body: unknown, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function get(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

describe("POST /api/auth/login", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("logs in through Spring, stores httpOnly cookies and returns only the user", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(TOKENS))
      .mockResolvedValueOnce(json(USER));
    vi.stubGlobal("fetch", fetchMock);

    const response = await loginRoute(
      post("/api/auth/login", {
        email: "a@company.com",
        password: "secret123",
        rememberMe: false,
      }),
    );

    expect(response.status).toBe(200);
    const rawBody = await response.text();
    expect(JSON.parse(rawBody)).toEqual(USER);
    expect(rawBody).not.toContain("access-token-1");
    expect(rawBody).not.toContain("refresh-token-1");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/auth/login",
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: "a@company.com",
      password: "secret123",
    });
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(
      "Bearer access-token-1",
    );

    const access = response.cookies.get("sd_access");
    const refresh = response.cookies.get("sd_refresh");
    expect(access?.value).toBe("access-token-1");
    expect(access?.httpOnly).toBe(true);
    expect(access?.sameSite).toBe("lax");
    expect(access?.path).toBe("/");
    expect(access?.maxAge).toBeUndefined();
    expect(refresh?.value).toBe("refresh-token-1");
    expect(refresh?.httpOnly).toBe(true);
  });

  it("makes the cookies persistent for rememberMe sessions", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json(TOKENS))
        .mockResolvedValueOnce(json(USER)),
    );

    const response = await loginRoute(
      post("/api/auth/login", {
        email: "a@company.com",
        password: "secret123",
        rememberMe: true,
      }),
    );

    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(2592000);
    expect(response.cookies.get("sd_access")?.maxAge).toBe(2592000);
    expect(response.cookies.get("sd_remember")?.value).toBe("1");
  });

  it("forwards backend credential errors without setting cookies", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          json({ status: 401, message: "Invalid email or password" }, 401),
        ),
    );

    const response = await loginRoute(
      post("/api/auth/login", {
        email: "a@company.com",
        password: "wrong",
        rememberMe: false,
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      message: "Invalid email or password",
    });
    expect(response.cookies.get("sd_access")).toBeUndefined();
    expect(response.cookies.get("sd_refresh")).toBeUndefined();
  });

  it("rejects malformed bodies without contacting the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await loginRoute(post("/api/auth/login", { email: 1 }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 502 when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));

    const response = await loginRoute(
      post("/api/auth/login", {
        email: "a@company.com",
        password: "secret123",
      }),
    );

    expect(response.status).toBe(502);
    expect(response.cookies.get("sd_access")).toBeUndefined();
  });
});

describe("POST /api/auth/register", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("forwards the allow-listed registration payload and returns 201", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(USER, 201));
    vi.stubGlobal("fetch", fetchMock);

    const response = await registerRoute(
      post("/api/auth/register", {
        fullName: "Nguyen Van A",
        email: "a@company.com",
        password: "secret123",
        role: "ROLE_ADMIN",
      }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual(USER);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent).toEqual({
      fullName: "Nguyen Van A",
      email: "a@company.com",
      password: "secret123",
    });
    expect(sent).not.toHaveProperty("role");
  });
});

describe("POST /api/auth/refresh", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns 401 when no refresh cookie is present", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await refreshRoute(post("/api/auth/refresh", {}));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rotates cookies and keeps persistent sessions persistent", async () => {
    const rotated = {
      ...TOKENS,
      accessToken: "access-token-2",
      refreshToken: "refresh-token-2",
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(json(rotated));
    vi.stubGlobal("fetch", fetchMock);

    const response = await refreshRoute(
      post("/api/auth/refresh", {}, "sd_refresh=refresh-token-1; sd_remember=1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(response.cookies.get("sd_access")?.value).toBe("access-token-2");
    expect(response.cookies.get("sd_refresh")?.value).toBe("refresh-token-2");
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(2592000);
  });

  it("clears cookies when rotation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(json({ message: "revoked" }, 401)),
    );

    const response = await refreshRoute(
      post("/api/auth/refresh", {}, "sd_refresh=refresh-token-1"),
    );

    expect(response.status).toBe(401);
    expect(response.cookies.get("sd_access")?.value).toBe("");
    expect(response.cookies.get("sd_access")?.maxAge).toBe(0);
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(0);
  });
});

describe("POST /api/auth/logout", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("revokes the refresh token upstream and clears cookies", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await logoutRoute(
      post("/api/auth/logout", {}, "sd_refresh=refresh-token-1"),
    );

    expect(response.status).toBe(204);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      refreshToken: "refresh-token-1",
    });
    expect(response.cookies.get("sd_access")?.maxAge).toBe(0);
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(0);
  });

  it("still clears cookies when the backend call fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const response = await logoutRoute(
      post("/api/auth/logout", {}, "sd_refresh=refresh-token-1"),
    );

    expect(response.status).toBe(204);
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(0);
  });
});

describe("GET /api/auth/me", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns 401 without cookies", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await meRoute(get("/api/auth/me"));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the current user for a valid access token", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(USER));
    vi.stubGlobal("fetch", fetchMock);

    const response = await meRoute(
      get("/api/auth/me", "sd_access=access-token-1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(USER);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer access-token-1",
    );
  });

  it("refreshes once and retries when the access token is rejected", async () => {
    const rotated = {
      ...TOKENS,
      accessToken: "access-token-2",
      refreshToken: "refresh-token-2",
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "expired" }, 401))
      .mockResolvedValueOnce(json(rotated))
      .mockResolvedValueOnce(json(USER));
    vi.stubGlobal("fetch", fetchMock);

    const response = await meRoute(
      get("/api/auth/me", "sd_access=access-token-1; sd_refresh=refresh-token-1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(USER);
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/auth/refresh",
    );
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe(
      "Bearer access-token-2",
    );
    expect(response.cookies.get("sd_access")?.value).toBe("access-token-2");
    expect(response.cookies.get("sd_refresh")?.value).toBe("refresh-token-2");
  });

  it("clears the session and returns 401 when refresh fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "expired" }, 401))
      .mockResolvedValueOnce(json({ message: "revoked" }, 401));
    vi.stubGlobal("fetch", fetchMock);

    const response = await meRoute(
      get("/api/auth/me", "sd_access=access-token-1; sd_refresh=dead"),
    );

    expect(response.status).toBe(401);
    expect(response.cookies.get("sd_access")?.maxAge).toBe(0);
    expect(response.cookies.get("sd_refresh")?.maxAge).toBe(0);
  });
});
