/**
 * Day 19 reuses the existing manager endpoints; there is no dedicated agent
 * analytics API. Ticket aggregates and workload are derived client-side from
 * the department ticket list and roster.
 */
export {
  getDepartmentAgentRoster,
  getDepartmentTickets,
  getManagerDashboard,
} from "@/features/manager-dashboard/api";
