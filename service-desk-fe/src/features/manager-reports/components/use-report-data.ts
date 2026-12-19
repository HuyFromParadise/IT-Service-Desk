"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getDepartmentAgentRoster,
  getDepartmentTickets,
  getManagerDashboard,
} from "@/features/manager-dashboard/api";
import {
  getAgentPerformanceReport,
  getSlaComplianceReport,
  getTicketsByStatusReport,
} from "../api";

/**
 * Loads the department ticket list plus the three backend report snapshots.
 * The report endpoints only support department scope, so date/agent/category/
 * priority filters are applied client-side.
 */
export function useReportData() {
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", "manager"],
    queryFn: getManagerDashboard,
  });

  const departmentId = dashboardQuery.data?.departmentId ?? null;
  const enabled = departmentId !== null;

  const rosterQuery = useQuery({
    queryKey: ["manager", "department-agent-roster", departmentId],
    queryFn: () => getDepartmentAgentRoster(departmentId as number),
    enabled,
  });

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "manager", "department"],
    queryFn: ({ signal }) => getDepartmentTickets({ signal }),
    enabled,
  });

  const statusQuery = useQuery({
    queryKey: ["reports", "tickets-by-status", departmentId],
    queryFn: () => getTicketsByStatusReport(departmentId),
    enabled,
  });

  const performanceQuery = useQuery({
    queryKey: ["reports", "agent-performance", departmentId],
    queryFn: () => getAgentPerformanceReport(departmentId),
    enabled,
  });

  const complianceQuery = useQuery({
    queryKey: ["reports", "sla-compliance", departmentId],
    queryFn: () => getSlaComplianceReport(departmentId),
    enabled,
  });

  const isPending =
    dashboardQuery.isPending ||
    (enabled &&
      (rosterQuery.isPending ||
        ticketsQuery.isPending ||
        statusQuery.isPending ||
        performanceQuery.isPending ||
        complianceQuery.isPending));

  const isError =
    dashboardQuery.isError ||
    rosterQuery.isError ||
    ticketsQuery.isError ||
    statusQuery.isError ||
    performanceQuery.isError ||
    complianceQuery.isError;

  const error =
    dashboardQuery.error ??
    rosterQuery.error ??
    ticketsQuery.error ??
    statusQuery.error ??
    performanceQuery.error ??
    complianceQuery.error;

  const refetch = () => {
    void dashboardQuery.refetch();
    if (enabled) {
      void rosterQuery.refetch();
      void ticketsQuery.refetch();
      void statusQuery.refetch();
      void performanceQuery.refetch();
      void complianceQuery.refetch();
    }
  };

  return {
    departmentId,
    departmentName: dashboardQuery.data?.departmentName ?? null,
    isPending,
    isError,
    error,
    refetch,
    agents: rosterQuery.data ?? [],
    tickets: ticketsQuery.data ?? [],
    statusCounts: statusQuery.data,
    agentPerformance: performanceQuery.data,
    slaCompliance: complianceQuery.data,
  };
}
