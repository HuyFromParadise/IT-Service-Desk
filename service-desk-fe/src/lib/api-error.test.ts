import { describe, expect, it } from "vitest";
import { toApiError } from "./api-error";

function axiosError(response?: { status: number; data?: unknown }) {
  return Object.assign(new Error("Request failed"), {
    isAxiosError: true,
    response: response
      ? { status: response.status, data: response.data }
      : undefined,
  });
}

describe("toApiError", () => {
  it("extracts status, message and field errors from an API error response", () => {
    const result = toApiError(
      axiosError({
        status: 400,
        data: {
          status: 400,
          error: "Bad Request",
          message: "Validation failed",
          validationErrors: { email: "Email is already in use" },
        },
      }),
    );

    expect(result).toEqual({
      status: 400,
      message: "Validation failed",
      fieldErrors: { email: "Email is already in use" },
    });
  });

  it("returns a friendly network message when no response was received", () => {
    const result = toApiError(axiosError());

    expect(result.status).toBe(0);
    expect(result.message).toBe(
      "Unable to reach the server. Check your connection and try again.",
    );
    expect(result.fieldErrors).toEqual({});
  });

  it("falls back to the HTTP status when the body has no message", () => {
    const result = toApiError(axiosError({ status: 403 }));

    expect(result.status).toBe(403);
    expect(result.message).toContain("403");
  });

  it("normalizes non-Axios failures without leaking internals", () => {
    const result = toApiError(new TypeError("Cannot read properties of undefined"));

    expect(result).toEqual({
      status: 0,
      message: "Something went wrong. Please try again.",
      fieldErrors: {},
    });
  });

  it("returns an already-normalized error unchanged", () => {
    const normalized = {
      status: 401,
      message: "Invalid email or password",
      fieldErrors: {},
    };

    expect(toApiError(normalized)).toBe(normalized);
  });
});
