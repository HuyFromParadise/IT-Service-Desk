import { api } from "@/lib/axios";
import type {
  AgentPerformanceDto,
  SlaComplianceDto,
  StatusCountDto,
} from "@/types/api";

function departmentParams(
  departmentId: number | null,
): { departmentId: number } | undefined {
  return departmentId !== null ? { departmentId } : undefined;
}

/** GET /api/reports/tickets-by-status (MANAGER/ADMIN scoped). */
export async function getTicketsByStatusReport(
  departmentId: number | null = null,
): Promise<StatusCountDto[]> {
  const { data } = await api.get<StatusCountDto[]>(
    "/reports/tickets-by-status",
    { params: departmentParams(departmentId) },
  );
  return data;
}

/** GET /api/reports/agent-performance (MANAGER/ADMIN scoped). */
export async function getAgentPerformanceReport(
  departmentId: number | null = null,
): Promise<AgentPerformanceDto[]> {
  const { data } = await api.get<AgentPerformanceDto[]>(
    "/reports/agent-performance",
    { params: departmentParams(departmentId) },
  );
  return data;
}

/** GET /api/reports/sla-compliance (MANAGER/ADMIN scoped). */
export async function getSlaComplianceReport(
  departmentId: number | null = null,
): Promise<SlaComplianceDto> {
  const { data } = await api.get<SlaComplianceDto>(
    "/reports/sla-compliance",
    { params: departmentParams(departmentId) },
  );
  return data;
}
