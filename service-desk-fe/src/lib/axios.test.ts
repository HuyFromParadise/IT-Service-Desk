import {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, refreshSession } from "./axios";

let originalAdapter: typeof api.defaults.adapter;

function okResponse(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
): AxiosResponse {
  return {
    data,
    status,
    statusText: "OK",
    headers: {},
    config,
  };
}

function rejectResponse(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): never {
  const response = okResponse(config, data, status);
  throw new AxiosError(
    `Request failed with status code ${status}`,
    "ERR_BAD_RESPONSE",
    config,
    null,
    response,
  );
}

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("api client 401 refresh", () => {
  beforeEach(() => {
    originalAdapter = api.defaults.adapter;
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    vi.unstubAllGlobals();
  });

  it("runs a single refresh for parallel 401s and retries each request once", async () => {
    const attempts = new Map<string, number>();
    const adapter: AxiosAdapter = async (config) => {
      const key = config.url ?? "";
      attempts.set(key, (attempts.get(key) ?? 0) + 1);
      if (!(config as InternalAxiosRequestConfig & { _retry?: boolean })._retry) {
        return rejectResponse(config, 401, { message: "Token expired" });
      }
      return okResponse(config, { url: key });
    };
    api.defaults.adapter = adapter;

    const gate = deferredResponse();
    const fetchMock = vi.fn(() => gate.promise);
    vi.stubGlobal("fetch", fetchMock);

    const requests = [
      api.get("/tickets/1"),
      api.get("/tickets/2"),
      api.get("/tickets/3"),
    ];

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    gate.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const results = await Promise.all(requests);

    expect(results.map((result) => result.data)).toEqual([
      { url: "/tickets/1" },
      { url: "/tickets/2" },
      { url: "/tickets/3" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/refresh",
      expect.objectContaining({ method: "POST" }),
    );
    expect([...attempts.values()]).toEqual([2, 2, 2]);
  });

  it("rejects with the original error when the refresh fails", async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) =>
      rejectResponse(config, 401, { message: "Token expired" }),
    );
    api.defaults.adapter = adapter;
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.get("/tickets/1")).rejects.toMatchObject({
      status: 401,
      message: "Token expired",
    });
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it("does not retry more than once when the refreshed token is still rejected", async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) =>
      rejectResponse(config, 401, { message: "Still unauthorized" }),
    );
    api.defaults.adapter = adapter;
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.get("/tickets/1")).rejects.toMatchObject({
      status: 401,
      message: "Still unauthorized",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  it("does not try to refresh when an auth endpoint returns 401", async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) =>
      rejectResponse(config, 401, { message: "Invalid credentials" }),
    );
    api.defaults.adapter = adapter;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.post("/auth/login", {})).rejects.toMatchObject({
      status: 401,
      message: "Invalid credentials",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes through non-401 errors without refreshing", async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) =>
      rejectResponse(config, 500, { message: "Server exploded" }),
    );
    api.defaults.adapter = adapter;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.get("/tickets/1")).rejects.toMatchObject({
      status: 500,
      message: "Server exploded",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shares one in-flight refresh request between direct callers", async () => {
    const gate = deferredResponse();
    const fetchMock = vi.fn(() => gate.promise);
    vi.stubGlobal("fetch", fetchMock);

    const first = refreshSession();
    const second = refreshSession();
    gate.resolve(new Response(null, { status: 200 }));

    await expect(Promise.all([first, second])).resolves.toEqual([
      undefined,
      undefined,
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
