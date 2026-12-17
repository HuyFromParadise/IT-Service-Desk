import { describe, expect, it } from "vitest";
import { buildSession } from "./session";

describe("buildSession", () => {
  it("builds a session from JWT claims", () => {
    const session = buildSession(
      {
        sub: "agent@company.com",
        userId: 12,
        roles: ["ROLE_AGENT", "ROLE_MANAGER"],
        exp: 1_800_000_000,
      },
      null,
    );

    expect(session).toEqual({
      userId: 12,
      email: "agent@company.com",
      roles: ["MANAGER", "AGENT"],
      activeRole: "MANAGER",
      expiresAt: 1_800_000_000_000,
    });
  });

  it("honors a valid active-role cookie", () => {
    const session = buildSession(
      { sub: "multi@company.com", userId: 3, roles: ["ROLE_ADMIN", "ROLE_AGENT"] },
      "AGENT",
    );

    expect(session?.activeRole).toBe("AGENT");
  });

  it("ignores an invalid active-role cookie", () => {
    const session = buildSession(
      { sub: "agent@company.com", userId: 4, roles: ["ROLE_AGENT"] },
      "ADMIN",
    );

    expect(session?.activeRole).toBe("AGENT");
  });

  it("returns null without a subject", () => {
    expect(buildSession({ roles: ["ROLE_ADMIN"] }, null)).toBeNull();
  });

  it("defaults unknown roles to EMPLOYEE", () => {
    const session = buildSession({ sub: "x@company.com" }, null);

    expect(session?.roles).toEqual([]);
    expect(session?.activeRole).toBe("EMPLOYEE");
    expect(session?.expiresAt).toBeNull();
  });
});
