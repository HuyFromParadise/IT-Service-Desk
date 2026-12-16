import { describe, expect, it } from "vitest";
import { shouldRetryQuery } from "./query-client";

describe("shouldRetryQuery", () => {
  it("retries server and network failures up to two times", () => {
    expect(shouldRetryQuery(0, { status: 500 })).toBe(true);
    expect(shouldRetryQuery(1, { status: 503 })).toBe(true);
    expect(shouldRetryQuery(0, { status: 0 })).toBe(true);
  });

  it("stops retrying after two attempts", () => {
    expect(shouldRetryQuery(2, { status: 500 })).toBe(false);
  });

  it("never retries client errors", () => {
    expect(shouldRetryQuery(0, { status: 400 })).toBe(false);
    expect(shouldRetryQuery(0, { status: 401 })).toBe(false);
    expect(shouldRetryQuery(0, { status: 403 })).toBe(false);
    expect(shouldRetryQuery(0, { status: 404 })).toBe(false);
  });
});
