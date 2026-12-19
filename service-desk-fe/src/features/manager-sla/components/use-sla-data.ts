"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getDepartmentAgentRoster,
  getDepartmentTickets,
  getManagerDashboard,
} from "@/features/manager-dashboard/api";
import { getSlaComplianceReport } from "@/features/manager-reports/api";

/**
 * Shared department data for MGR-06. Reuses the same query keys as the
 * manager dashboard and agent workspace so reassignments stay in sync.
 */
export function useSlaData() {
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", "manager"],
    queryFn: getManagerDashboard,
  });

  const departmentId = dashboardQuery.data?.departmentId ?? null;

  const rosterQuery = useQuery({
    queryKey: ["manager", "department-agent-roster", departmentId],
    queryFn: () => getDepartmentAgentRoster(departmentId as number),
    enabled: departmentId !== null,
  });

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "manager", "department"],
    queryFn: ({ signal }) => getDepartmentTickets({ signal }),
    enabled: departmentId !== null,
  });

  const complianceQuery = useQuery({
    queryKey: ["reports", "sla-compliance", departmentId],
    queryFn: () => getSlaComplianceReport(departmentId),
    enabled: departmentId !== null,
  });

  const isPending =
    dashboardQuery.isPending ||
    (departmentId !== null &&
      (rosterQuery.isPending ||
        ticketsQuery.isPending ||
        complianceQuery.isPending));

  const isError =
    dashboardQuery.isError ||
    rosterQuery.isError ||
    ticketsQuery.isError ||
    complianceQuery.isError;

  const error =
    dashboardQuery.error ??
    rosterQuery.error ??
    ticketsQuery.error ??
    complianceQuery.error;

  const refetch = () => {
    void dashboardQuery.refetch();
    if (departmentId !== null) {
      void rosterQuery.refetch();
      void ticketsQuery.refetch();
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
    compliance: complianceQuery.data,
    complianceUpdatedAt: complianceQuery.dataUpdatedAt,
    ticketsUpdatedAt: ticketsQuery.dataUpdatedAt,
  };
}
