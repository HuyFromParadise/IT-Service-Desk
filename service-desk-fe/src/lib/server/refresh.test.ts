import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshTokens } from "./refresh";

const TOKENS = {
  accessToken: "access-2",
  refreshToken: "refresh-2",
  tokenType: "Bearer",
  expiresIn: 900,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("refreshTokens", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shares one refresh request across concurrent callers", async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const first = refreshTokens("refresh-1");
    const second = refreshTokens("refresh-1");
    resolveFetch(jsonResponse(TOKENS));

    await expect(Promise.all([first, second])).resolves.toEqual([
      TOKENS,
      TOKENS,
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ refreshToken: "refresh-1" }),
    });
  });

  it("resolves null on rejection and retries on the next call", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse(TOKENS));
    vi.stubGlobal("fetch", fetchMock);

    await expect(refreshTokens("refresh-1")).resolves.toBeNull();
    await expect(refreshTokens("refresh-1")).resolves.toEqual(TOKENS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("resolves null when the network throws or the payload is malformed", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(jsonResponse({ accessToken: 1 })),
    );

    await expect(refreshTokens("refresh-a")).resolves.toBeNull();
    await expect(refreshTokens("refresh-b")).resolves.toBeNull();
  });

  it("returns null immediately for an empty refresh token without fetching", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(refreshTokens("")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
