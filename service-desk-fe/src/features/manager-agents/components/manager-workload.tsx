"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Users } from "lucide-react";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  LoadingState,
  UserAvatar,
  type DataTableColumn,
  type DateRange,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import {
  filterTicketsByDateRange,
  formatDurationHours,
} from "@/features/manager-dashboard/model";
import { useNow } from "@/features/manager-dashboard/use-now";
import { toApiError } from "@/lib/api-error";
import {
  agentHasActiveWorkload,
  buildAgentWorkloadRows,
  type AgentWorkloadRow,
} from "../model";
import { useManagerAgentData } from "./use-manager-agent-data";

type WorkloadGrouping = "priority" | "status";

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  LOW: "#9ca3af",
  MEDIUM: "#3b82f6",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const ACTIVE_STATUSES: readonly TicketStatus[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
];

const STATUS_COLORS: Record<TicketStatus, string> = {
  NEW: "#3b82f6",
  OPEN: "#6366f1",
  IN_PROGRESS: "#f97316",
  WAITING_FOR_EMPLOYEE: "#eab308",
  RESOLVED: "#22c55e",
  CLOSED: "#9ca3af",
  REOPENED: "#a855f7",
  CANCELLED: "#6b7280",
};

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function parseAgentParam(value: string | null): string {
  return value && /^[1-9]\d*$/.test(value) ? value : "";
}

/**
 * MGR-05 agent workload: per-agent active workload charts, overdue counts,
 * average resolution time and a comparison table, scoped by agent and date
 * range. Tickets are the department ticket list filtered by `createdAt`,
 * matching the manager dashboard's date-range semantics.
 */
export function ManagerWorkload() {
  const searchParams = useSearchParams();
  const {
    departmentId,
    isPending,
    isError,
    error,
    refetch,
    agents,
    tickets,
    ticketsQuery,
  } = useManagerAgentData();

  const now = useNow(ticketsQuery.dataUpdatedAt);
  const [range, setRange] = React.useState<DateRange>({ from: "", to: "" });
  const [agentId, setAgentId] = React.useState<string>(() =>
    parseAgentParam(searchParams.get("agentId")),
  );
  const [grouping, setGrouping] = React.useState<WorkloadGrouping>("priority");

  const filteredTickets = React.useMemo(
    () => filterTicketsByDateRange(tickets, range),
    [tickets, range],
  );
  const rows = React.useMemo(
    () => buildAgentWorkloadRows(agents, filteredTickets, now),
    [agents, filteredTickets, now],
  );

  // A stale or hand-edited `?agentId=` outside the roster should fall back to
  // "All agents" so the select and the rendered data always agree.
  const matchedAgentId =
    agentId && agents.some((agent) => String(agent.id) === agentId)
      ? agentId
      : "";

  const visibleRows = React.useMemo(
    () =>
      matchedAgentId
        ? rows.filter((row) => String(row.agentId) === matchedAgentId)
        : rows,
    [rows, matchedAgentId],
  );

  const visibleHasActive = visibleRows.some(agentHasActiveWorkload);
  let emptyTitle: string | null = null;
  if (visibleRows.length === 0) {
    emptyTitle = "Agent not found in your department";
  } else if (!visibleHasActive) {
    emptyTitle =
      visibleRows.length === 1
        ? `No active workload for ${visibleRows[0].agentName}`
        : "No active workload in the selected date range";
  }

  const chartData = visibleRows.map((row) => {
    const entry: Record<string, string | number> = {
      label: row.agentName,
    };
    if (grouping === "priority") {
      for (const priority of TICKET_PRIORITIES) {
        entry[priority] = row.priorityCounts[priority];
      }
    } else {
      for (const status of ACTIVE_STATUSES) {
        entry[status] = row.statusCounts[status];
      }
    }
    return entry;
  });

  const comparisonColumns: readonly DataTableColumn<AgentWorkloadRow>[] = [
    {
      id: "agent",
      header: "Agent",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar name={row.agentName} size="sm" decorative />
          <Link
            href={`/manager/agents?agent=${row.agentId}`}
            className="truncate font-medium underline-offset-4 hover:underline"
          >
            {row.agentName}
          </Link>
        </div>
      ),
    },
    {
      id: "activeTickets",
      header: "Active Tickets",
      cellClassName: "tabular-nums",
      cell: (row) => row.activeTickets,
    },
    {
      id: "newTickets",
      header: "New",
      cellClassName: "tabular-nums",
      cell: (row) => row.newTickets,
    },
    {
      id: "inProgressTickets",
      header: "In Progress",
      cellClassName: "tabular-nums",
      cell: (row) => row.inProgressTickets,
    },
    {
      id: "waitingForEmployeeTickets",
      header: "Waiting for Employee",
      cellClassName: "tabular-nums",
      cell: (row) => row.waitingForEmployeeTickets,
    },
    {
      id: "overdueTickets",
      header: "Overdue",
      cellClassName: "tabular-nums",
      cell: (row) => row.overdueTickets,
    },
    {
      id: "resolvedTickets",
      header: "Resolved",
      cellClassName: "tabular-nums",
      cell: (row) => row.resolvedTickets,
    },
    {
      id: "avgResolution",
      header: "Avg Resolution Time",
      cell: (row) => formatDurationHours(row.averageResolutionHours),
    },
  ];

  const chartAriaLabel =
    grouping === "priority"
      ? "Stacked bar chart of active tickets by priority per agent"
      : "Stacked bar chart of active tickets by status per agent";

  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Agent Workload
        </h1>
        <p className="text-sm text-muted-foreground">
          Compare active tickets, priorities, overdue counts and resolution
          time across department agents.
        </p>
      </header>

      {isError ? (
        <ErrorState
          title="Could not load agent workload"
          description={errorMessage(error)}
          onRetry={refetch}
        />
      ) : isPending ? (
        <LoadingState label="Loading agent workload" rows={6} />
      ) : departmentId === null ? (
        <EmptyState
          icon={Users}
          title="No department assigned"
          description="Managers need a department assignment to view agent workload."
        />
      ) : agents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No agents in this department"
          description="Agent accounts assigned to your department will appear here."
        />
      ) : (
        <>
          <Card className="min-w-0">
            <CardContent className="flex flex-wrap items-end gap-4 pt-6">
              <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
              <div className="min-w-48 space-y-2">
                <Label htmlFor="workload-agent-filter">Agent</Label>
                <select
                  id="workload-agent-filter"
                  value={matchedAgentId}
                  onChange={(event) => setAgentId(event.target.value)}
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All agents</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={String(agent.id)}>
                      {agent.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div
                role="group"
                aria-label="Group workload by"
                className="flex items-center gap-1.5"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={grouping === "priority" ? "default" : "outline"}
                  aria-pressed={grouping === "priority"}
                  onClick={() => setGrouping("priority")}
                >
                  By Priority
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={grouping === "status" ? "default" : "outline"}
                  aria-pressed={grouping === "status"}
                  onClick={() => setGrouping("status")}
                >
                  By Status
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Workload Distribution</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              {emptyTitle ? (
                <EmptyState
                  icon={Users}
                  title={emptyTitle}
                  description={
                    visibleRows.length === 0
                      ? "Select an agent from your department to view their workload."
                      : "No tickets assigned in the selected date range."
                  }
                />
              ) : (
                <div role="img" aria-label={chartAriaLabel} className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tickLine={false} />
                      <YAxis allowDecimals={false} tickLine={false} />
                      <Tooltip />
                      <Legend />
                      {grouping === "priority"
                        ? TICKET_PRIORITIES.map((priority) => (
                            <Bar
                              key={priority}
                              dataKey={priority}
                              name={TICKET_PRIORITY_META[priority].label}
                              stackId="workload"
                              fill={PRIORITY_COLORS[priority]}
                            />
                          ))
                        : ACTIVE_STATUSES.map((status) => (
                            <Bar
                              key={status}
                              dataKey={status}
                              name={TICKET_STATUS_META[status].label}
                              stackId="workload"
                              fill={STATUS_COLORS[status]}
                            />
                          ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Agent Comparison</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={comparisonColumns}
                data={visibleRows}
                getRowId={(row) => String(row.agentId)}
                caption="agent workload comparison"
                mobileTitle={(row) => (
                  <span className="flex items-center gap-2">
                    <UserAvatar name={row.agentName} size="sm" decorative />
                    <Link
                      href={`/manager/agents?agent=${row.agentId}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {row.agentName}
                    </Link>
                  </span>
                )}
                empty={
                  <EmptyState
                    icon={Users}
                    title="No agents match this filter"
                    description="Choose another agent or clear the agent filter."
                    action={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAgentId("")}
                      >
                        Clear agent filter
                      </Button>
                    }
                  />
                }
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
