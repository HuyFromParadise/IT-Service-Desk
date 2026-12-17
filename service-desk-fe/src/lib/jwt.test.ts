import { describe, expect, it } from "vitest";
import { decodeJwtPayload, isTokenExpired } from "./jwt";

function makeToken(payload: Record<string, unknown>): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

describe("decodeJwtPayload", () => {
  it("decodes a base64url payload", () => {
    const token = makeToken({
      sub: "user@company.com",
      userId: 7,
      roles: ["ROLE_AGENT"],
      exp: 1_800_000_000,
    });

    expect(decodeJwtPayload(token)).toEqual({
      sub: "user@company.com",
      userId: 7,
      roles: ["ROLE_AGENT"],
      exp: 1_800_000_000,
    });
  });

  it("returns null for malformed tokens", () => {
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload("a.b.c")).toBeNull();
    expect(decodeJwtPayload("")).toBeNull();
  });
});

describe("isTokenExpired", () => {
  const now = 1_700_000_000_000;

  it("is false while the expiry is in the future", () => {
    expect(isTokenExpired({ exp: now / 1000 + 60 }, now)).toBe(false);
  });

  it("is true once the expiry has passed", () => {
    expect(isTokenExpired({ exp: now / 1000 - 1 }, now)).toBe(true);
  });

  it("treats a token without exp as expired", () => {
    expect(isTokenExpired({}, now)).toBe(true);
  });
});
