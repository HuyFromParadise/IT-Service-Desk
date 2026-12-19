"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getDepartmentAgentRoster,
  getDepartmentTickets,
  getManagerDashboard,
} from "../api";

/**
 * Shared department agent data for MGR-04/MGR-05. The backend roster endpoint
 * is scoped to the manager's own department and returns inactive agents too
 * (`activeOnly=false`) so they remain visible with their account status.
 */
export function useManagerAgentData() {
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
    // Backend rejects /tickets/department for managers without a department.
    enabled: departmentId !== null,
  });

  // Disabled queries stay `isPending` in TanStack Query v5, so only count
  // roster/ticket loading once the dashboard has supplied a department.
  const isPending =
    dashboardQuery.isPending ||
    (departmentId !== null &&
      (rosterQuery.isPending || ticketsQuery.isPending));

  const isError =
    dashboardQuery.isError || ticketsQuery.isError || rosterQuery.isError;

  const error = dashboardQuery.error ?? rosterQuery.error ?? ticketsQuery.error;

  const refetch = () => {
    void dashboardQuery.refetch();
    if (departmentId !== null) {
      void rosterQuery.refetch();
      void ticketsQuery.refetch();
    }
  };

  return {
    dashboardQuery,
    rosterQuery,
    ticketsQuery,
    departmentId,
    departmentName: dashboardQuery.data?.departmentName ?? null,
    isPending,
    isError,
    error,
    refetch,
    agents: rosterQuery.data ?? [],
    tickets: ticketsQuery.data ?? [],
  };
}
