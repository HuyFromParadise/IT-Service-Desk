import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AgentPerformanceDto,
  SlaComplianceDto,
  StatusCountDto,
} from "@/types/api";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get },
}));

import {
  getAgentPerformanceReport,
  getSlaComplianceReport,
  getTicketsByStatusReport,
} from "./api";

describe("manager reports api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests status counts for the manager's department", async () => {
    const payload: StatusCountDto[] = [{ status: "NEW", count: 3 }];
    mocks.get.mockResolvedValueOnce({ data: payload });

    await expect(getTicketsByStatusReport(7)).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/reports/tickets-by-status", {
      params: { departmentId: 7 },
    });
  });

  it("omits departmentId for the scoped default", async () => {
    const payload: AgentPerformanceDto[] = [
      {
        agentId: 11,
        agentName: "Grace Hopper",
        agentEmail: "grace@company.com",
        activeTickets: 2,
        resolvedTickets: 4,
        overdueTickets: 1,
      },
    ];
    mocks.get.mockResolvedValueOnce({ data: payload });

    await expect(getAgentPerformanceReport(null)).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/reports/agent-performance", {
      params: undefined,
    });
  });

  it("requests SLA compliance", async () => {
    const payload: SlaComplianceDto = {
      totalTrackedTickets: 9,
      responseMetCount: 5,
      responseBreachedCount: 4,
      responseComplianceRate: 55.56,
      resolutionMetCount: 6,
      resolutionBreachedCount: 3,
      resolutionComplianceRate: 66.67,
    };
    mocks.get.mockResolvedValueOnce({ data: payload });

    await expect(getSlaComplianceReport(7)).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/reports/sla-compliance", {
      params: { departmentId: 7 },
    });
  });
});
