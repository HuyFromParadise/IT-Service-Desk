import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaPolicyRequest, SlaPolicyResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: {
    get: mocks.get,
    post: mocks.post,
    put: mocks.put,
  },
}));

import { createSlaPolicy, getSlaPolicies, updateSlaPolicy } from "./api";

const POLICY: SlaPolicyResponse = {
  id: 1,
  name: "Critical 24/7",
  priority: "CRITICAL",
  firstResponseMinutes: 15,
  resolutionMinutes: 240,
  active: true,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
};

const PAYLOAD: SlaPolicyRequest = {
  name: "Critical 24/7",
  priority: "CRITICAL",
  firstResponseMinutes: 15,
  resolutionMinutes: 240,
  active: true,
};

describe("admin SLA api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches all SLA policies", async () => {
    const controller = new AbortController();
    mocks.get.mockResolvedValueOnce({ data: [POLICY] });

    await expect(
      getSlaPolicies({ signal: controller.signal }),
    ).resolves.toEqual([POLICY]);
    expect(mocks.get).toHaveBeenCalledWith("/sla/policies", {
      signal: controller.signal,
    });
  });

  it("creates a policy with POST /sla/policies", async () => {
    mocks.post.mockResolvedValueOnce({ data: POLICY });

    await expect(createSlaPolicy(PAYLOAD)).resolves.toEqual(POLICY);
    expect(mocks.post).toHaveBeenCalledWith("/sla/policies", PAYLOAD);
  });

  it("updates a policy with PUT /sla/policies/{id}", async () => {
    const updated = { ...POLICY, active: false };
    mocks.put.mockResolvedValueOnce({ data: updated });

    await expect(
      updateSlaPolicy(1, { ...PAYLOAD, active: false }),
    ).resolves.toEqual(updated);
    expect(mocks.put).toHaveBeenCalledWith("/sla/policies/1", {
      ...PAYLOAD,
      active: false,
    });
  });

  it("never exposes delete or patch endpoints", async () => {
    const api = await import("./api");
    expect(Object.keys(api).sort()).toEqual([
      "createSlaPolicy",
      "getSlaPolicies",
      "updateSlaPolicy",
    ]);
  });
});
