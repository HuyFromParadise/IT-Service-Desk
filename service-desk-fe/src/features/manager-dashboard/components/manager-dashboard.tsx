"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CircleCheck,
  Clock,
  Download,
  Loader,
  ShieldCheck,
  Sparkles,
  Tickets,
  TriangleExclamationPoint,
  UserMinus,
  type LucideIcon,
} from "lucide-react";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatCard,
  type DataTableColumn,
  type DateRange,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type TicketPriority,
} from "@/constants/ticket";
import { formatTimeRemaining } from "@/features/dashboard/agent-model";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import type { TicketResponse } from "@/types/api";
import { useNow } from "../use-now";
import {
  assignDepartmentTicket,
  getDepartmentAgents,
  getDepartmentTickets,
  getManagerDashboard,
} from "../api";
import {
  buildAgentPerformance,
  buildSlaBuckets,
  buildTicketsCsv,
  buildVolumeSeries,
  countTicketsByManagerPriority,
  countTicketsByManagerStatus,
  filterTicketsByDateRange,
  formatDurationHours,
  isActiveTicket,
  isOverdueTicket,
  summarizeManagerTickets,
  type AgentPerformanceRow,
} from "../model";

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  LOW: "#9ca3af",
  MEDIUM: "#3b82f6",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const SLA_COLORS: Record<string, string> = {
  ON_TRACK: "#22c55e",
  AT_RISK: "#f59e0b",
  BREACHED: "#ef4444",
  NO_SLA: "#9ca3af",
};

const UNASSIGNED_COLUMNS: readonly DataTableColumn<TicketResponse>[] = [
  {
    id: "ticketNumber",
    header: "Ticket Number",
    cell: (ticket) => (
      <Link
        href={`/manager/tickets?ticket=${ticket.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {ticket.ticketNumber}
      </Link>
    ),
  },
  {
    id: "title",
    header: "Subject",
    cell: (ticket) => (
      <span className="line-clamp-2 max-w-64">{ticket.title}</span>
    ),
  },
  {
    id: "priority",
    header: "Priority",
    cell: (ticket) => (
      <PriorityBadge priority={ticket.priority} showIcon={false} />
    ),
  },
  {
    id: "category",
    header: "Category",
    cell: (ticket) => ticket.categoryName ?? "—",
  },
  {
    id: "createdBy",
    header: "Created By",
    cell: (ticket) => ticket.createdByName ?? "—",
  },
  {
    id: "createdAt",
    header: "Created At",
    cell: (ticket) => formatDate(ticket.createdAt),
  },
  {
    id: "slaDueAt",
    header: "SLA Deadline",
    cell: (ticket) =>
      ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
  },
];

const OVERDUE_COLUMNS: readonly DataTableColumn<TicketResponse>[] = [
  {
    id: "ticketNumber",
    header: "Ticket Number",
    cell: (ticket) => (
      <Link
        href={`/manager/tickets?ticket=${ticket.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {ticket.ticketNumber}
      </Link>
    ),
  },
  {
    id: "title",
    header: "Subject",
    cell: (ticket) => (
      <span className="line-clamp-2 max-w-64">{ticket.title}</span>
    ),
  },
  {
    id: "priority",
    header: "Priority",
    cell: (ticket) => (
      <PriorityBadge priority={ticket.priority} showIcon={false} />
    ),
  },
  {
    id: "assignedAgent",
    header: "Assigned Agent",
    cell: (ticket) => ticket.assignedToName ?? "Unassigned",
  },
  {
    id: "slaDueAt",
    header: "SLA Deadline",
    cell: (ticket) =>
      ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
  },
  {
    id: "timeOverdue",
    header: "Time Overdue",
    cell: (ticket) => formatTimeRemaining(ticket.slaDueAt) ?? "—",
  },
];

const AGENT_PERFORMANCE_COLUMNS: readonly DataTableColumn<AgentPerformanceRow>[] =
  [
    {
      id: "agentName",
      header: "Agent Name",
      cell: (row) => row.agentName,
    },
    {
      id: "assigned",
      header: "Assigned Tickets",
      cell: (row) => row.assignedTickets,
    },
    {
      id: "inProgress",
      header: "In Progress Tickets",
      cell: (row) => row.inProgressTickets,
    },
    {
      id: "resolved",
      header: "Resolved Tickets",
      cell: (row) => row.resolvedTickets,
    },
    {
      id: "overdue",
      header: "Overdue Tickets",
      cell: (row) => row.overdueTickets,
    },
    {
      id: "avgResolution",
      header: "Average Resolution Time",
      cell: (row) => formatDurationHours(row.averageResolutionHours),
    },
  ];

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

interface SummaryCardDefinition {
  key: string;
  title: string;
  value: number | string;
  icon: LucideIcon;
}

export function ManagerDashboard() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();

  const [range, setRange] = React.useState<DateRange>({ from: "", to: "" });
  const [assigningTicket, setAssigningTicket] =
    React.useState<TicketResponse | null>(null);
  const [selectedAgentId, setSelectedAgentId] = React.useState("");

  const dashboardQuery = useQuery({
    queryKey: ["dashboard", "manager", range.from, range.to],
    queryFn: getManagerDashboard,
  });
  const ticketsQuery = useQuery({
    queryKey: ["tickets", "manager", "department", range.from, range.to],
    queryFn: ({ signal }) => getDepartmentTickets({ signal }),
  });
  const now = useNow(
    Math.max(dashboardQuery.dataUpdatedAt, ticketsQuery.dataUpdatedAt),
  );

  const departmentId = dashboardQuery.data?.departmentId ?? null;
  const departmentName =
    dashboardQuery.data?.departmentName?.trim() ||
    user?.departmentName?.trim() ||
    "Your Department";

  const agentsQuery = useQuery({
    queryKey: ["manager", "department-agents", departmentId],
    queryFn: () => getDepartmentAgents(departmentId as number),
    enabled: assigningTicket !== null && departmentId !== null,
  });

  const assignMutation = useMutation({
    mutationFn: (input: { ticketId: number; agentId: number }) =>
      assignDepartmentTicket(input.ticketId, input.agentId),
    onSuccess: (updated, variables) => {
      const agentName =
        updated.assignedToName ??
        agentsQuery.data?.find((agent) => agent.id === variables.agentId)
          ?.fullName ??
        "agent";
      toast.success(
        `Ticket ${updated.ticketNumber} assigned to ${agentName}`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["dashboard", "manager"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["tickets", "manager", "department"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["ticket-detail", updated.id],
      });
      setAssigningTicket(null);
      setSelectedAgentId("");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error) ?? "Could not assign ticket");
    },
  });

  const isLoading = dashboardQuery.isPending || ticketsQuery.isPending;
  const hasError = dashboardQuery.isError || ticketsQuery.isError;

  const filteredTickets = React.useMemo(
    () => filterTicketsByDateRange(ticketsQuery.data ?? [], range),
    [ticketsQuery.data, range],
  );
  const summary = React.useMemo(
    () => summarizeManagerTickets(filteredTickets, now),
    [filteredTickets, now],
  );
  const statusCounts = React.useMemo(
    () => countTicketsByManagerStatus(filteredTickets),
    [filteredTickets],
  );
  const priorityCounts = React.useMemo(
    () => countTicketsByManagerPriority(filteredTickets),
    [filteredTickets],
  );
  const volumeSeries = React.useMemo(
    () => buildVolumeSeries(filteredTickets, range),
    [filteredTickets, range],
  );
  const agentPerformance = React.useMemo(
    () => buildAgentPerformance(filteredTickets, now),
    [filteredTickets, now],
  );
  const slaBuckets = React.useMemo(
    () => buildSlaBuckets(filteredTickets, now),
    [filteredTickets, now],
  );

  const unassignedTickets = React.useMemo(
    () =>
      filteredTickets.filter(
        (ticket) => isActiveTicket(ticket) && ticket.assignedToId === null,
      ),
    [filteredTickets],
  );
  const overdueTickets = React.useMemo(
    () =>
      filteredTickets
        .filter((ticket) => isOverdueTicket(ticket, now))
        .sort(
          (left, right) =>
            (Date.parse(left.slaDueAt ?? "") || 0) -
            (Date.parse(right.slaDueAt ?? "") || 0),
        ),
    [filteredTickets, now],
  );

  const statusData = TICKET_STATUSES.map((status) => ({
    label: TICKET_STATUS_META[status].label,
    count: statusCounts[status],
  }));
  const priorityData = TICKET_PRIORITIES.map((priority) => ({
    priority,
    label: TICKET_PRIORITY_META[priority].label,
    count: priorityCounts[priority],
  }));
  const workloadData = agentPerformance.map((row) => ({
    label: row.agentName,
    count: row.assignedTickets,
  }));
  const resolutionData = agentPerformance
    .filter((row) => row.averageResolutionHours !== null)
    .map((row) => ({
      label: row.agentName,
      hours: row.averageResolutionHours as number,
      display: formatDurationHours(row.averageResolutionHours),
    }));

  const summaryCards: SummaryCardDefinition[] = [
    {
      key: "total",
      title: "Total Department Tickets",
      value: summary.totalTickets,
      icon: Tickets,
    },
    {
      key: "new",
      title: "New Tickets",
      value: summary.newTickets,
      icon: Sparkles,
    },
    {
      key: "unassigned",
      title: "Unassigned Tickets",
      value: summary.unassignedTickets,
      icon: UserMinus,
    },
    {
      key: "inProgress",
      title: "In Progress Tickets",
      value: summary.inProgressTickets,
      icon: Loader,
    },
    {
      key: "waiting",
      title: "Waiting for Employee",
      value: summary.waitingForEmployeeTickets,
      icon: Clock,
    },
    {
      key: "resolved",
      title: "Resolved Tickets",
      value: summary.resolvedTickets,
      icon: CircleCheck,
    },
    {
      key: "overdue",
      title: "Overdue Tickets",
      value: summary.overdueTickets,
      icon: TriangleExclamationPoint,
    },
    {
      key: "sla",
      title: "SLA Compliance Rate",
      value:
        summary.slaComplianceRate === null
          ? "—"
          : `${summary.slaComplianceRate}%`,
      icon: ShieldCheck,
    },
  ];

  const retry = () => {
    void dashboardQuery.refetch();
    void ticketsQuery.refetch();
  };

  const closeAssignDialog = () => {
    setAssigningTicket(null);
    setSelectedAgentId("");
  };

  const handleAssign = () => {
    if (!assigningTicket || !selectedAgentId) return;
    assignMutation.mutate({
      ticketId: assigningTicket.id,
      agentId: Number(selectedAgentId),
    });
  };

  const handleExport = () => {
    try {
      const csv = buildTicketsCsv(filteredTickets);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `department-report-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Report exported");
    } catch {
      toast.error("Could not export report");
    }
  };

  const agents = agentsQuery.data ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-muted-foreground">
            {departmentName}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Manager Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Department overview of ticket volume, workload and SLA performance.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <DateRangePicker
            from={range.from}
            to={range.to}
            onChange={setRange}
          />
          <Button
            type="button"
            variant="outline"
            onClick={handleExport}
            disabled={isLoading || hasError}
          >
            <Download aria-hidden="true" />
            Export Report
          </Button>
        </div>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load department dashboard"
          description={getErrorMessage(
            dashboardQuery.error ?? ticketsQuery.error,
          )}
          onRetry={retry}
        />
      ) : isLoading ? (
        <LoadingState label="Loading manager dashboard" rows={4} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">Department summary</h2>
            <div
              role="region"
              aria-label="Department summary"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              {summaryCards.map((card) => (
                <StatCard
                  key={card.key}
                  title={card.title}
                  value={card.value}
                  icon={card.icon}
                />
              ))}
            </div>
          </section>

          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <Card
              role="region"
              aria-label="Tickets by Status"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Tickets by Status</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Bar chart of department tickets by status"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Bar dataKey="count" name="Tickets" fill="#3b82f6" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Tickets by Status data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Status</th>
                      <th scope="col">Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusData.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Tickets by Priority"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Tickets by Priority</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Pie chart of department tickets by priority"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={priorityData}
                        dataKey="count"
                        nameKey="label"
                        innerRadius={45}
                        outerRadius={75}
                      >
                        {priorityData.map((row) => (
                          <Cell
                            key={row.priority}
                            fill={PRIORITY_COLORS[row.priority]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Tickets by Priority data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Priority</th>
                      <th scope="col">Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityData.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Ticket Volume Over Time"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Ticket Volume Over Time</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Line chart of ticket volume over time"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={volumeSeries}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="count"
                        name="Tickets"
                        stroke="#6366f1"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Ticket Volume Over Time data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {volumeSeries.map((point) => (
                      <tr key={point.key}>
                        <th scope="row">{point.label}</th>
                        <td>{point.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Agent Workload Distribution"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Agent Workload Distribution</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                {workloadData.length === 0 ? (
                  <EmptyState
                    title="No agent workload yet"
                    description="Active assignments will appear here."
                    className="py-8"
                  />
                ) : (
                  <div
                    role="img"
                    aria-label="Bar chart of active tickets assigned to each agent"
                    className="h-56 w-full"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={workloadData}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis dataKey="label" fontSize={12} />
                        <YAxis
                          allowDecimals={false}
                          fontSize={12}
                          width={28}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="count"
                          name="Active tickets"
                          fill="#14b8a6"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <table className="sr-only">
                  <caption>Agent Workload Distribution data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Agent</th>
                      <th scope="col">Active Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workloadData.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Average Resolution Time"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Average Resolution Time</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                {resolutionData.length === 0 ? (
                  <EmptyState
                    title="No resolution data yet"
                    description="Resolved tickets will populate average resolution times."
                    className="py-8"
                  />
                ) : (
                  <div
                    role="img"
                    aria-label="Bar chart of average resolution time by agent"
                    className="h-56 w-full"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={resolutionData}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis dataKey="label" fontSize={12} />
                        <YAxis
                          allowDecimals={false}
                          fontSize={12}
                          width={36}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="hours"
                          name="Average hours"
                          fill="#f97316"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <table className="sr-only">
                  <caption>Average Resolution Time data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Agent</th>
                      <th scope="col">Average Resolution Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resolutionData.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.display}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="SLA Performance"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>SLA Performance</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Bar chart of tickets by SLA performance"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={slaBuckets}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Bar dataKey="count" name="Tickets">
                        {slaBuckets.map((bucket) => (
                          <Cell
                            key={bucket.key}
                            fill={SLA_COLORS[bucket.key]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>SLA Performance data</caption>
                  <thead>
                    <tr>
                      <th scope="col">SLA Status</th>
                      <th scope="col">Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slaBuckets.map((row) => (
                      <tr key={row.key}>
                        <th scope="row">{row.label}</th>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          <Card role="region" aria-label="Unassigned Tickets" className="min-w-0">
            <CardHeader>
              <CardTitle>Unassigned Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={UNASSIGNED_COLUMNS}
                data={unassignedTickets}
                getRowId={(ticket) => String(ticket.id)}
                caption="Unassigned tickets"
                actionsHeader="Action"
                rowActions={(ticket) => (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={`Assign ticket ${ticket.ticketNumber}`}
                    onClick={() => setAssigningTicket(ticket)}
                  >
                    Assign
                  </Button>
                )}
                mobileTitle={(ticket) => (
                  <span className="font-medium">
                    {ticket.ticketNumber} — {ticket.title}
                  </span>
                )}
                empty={
                  <EmptyState
                    title="No unassigned tickets"
                    description="Every active department ticket has an assigned agent."
                  />
                }
              />
            </CardContent>
          </Card>

          <Card role="region" aria-label="Overdue Tickets" className="min-w-0">
            <CardHeader>
              <CardTitle>Overdue Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={OVERDUE_COLUMNS}
                data={overdueTickets}
                getRowId={(ticket) => String(ticket.id)}
                caption="Overdue tickets"
                actionsHeader="Action"
                rowActions={(ticket) => (
                  <Link
                    href={`/manager/tickets?ticket=${ticket.id}`}
                    aria-label={`View ticket ${ticket.ticketNumber}`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    View
                  </Link>
                )}
                mobileTitle={(ticket) => (
                  <span className="font-medium">
                    {ticket.ticketNumber} — {ticket.title}
                  </span>
                )}
                empty={
                  <EmptyState
                    title="No overdue tickets"
                    description="No active tickets are past their SLA deadline."
                  />
                }
              />
            </CardContent>
          </Card>

          <Card role="region" aria-label="Agent Performance" className="min-w-0">
            <CardHeader>
              <CardTitle>Agent Performance</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={AGENT_PERFORMANCE_COLUMNS}
                data={agentPerformance}
                getRowId={(row) => String(row.agentId)}
                caption="Agent performance"
                mobileTitle={(row) => (
                  <span className="font-medium">{row.agentName}</span>
                )}
                empty={
                  <EmptyState
                    title="No agent activity"
                    description="Assigned tickets will appear as agents start working."
                  />
                }
              />
            </CardContent>
          </Card>
        </>
      )}

      <Dialog
        open={assigningTicket !== null}
        onOpenChange={(open) => {
          if (!open) closeAssignDialog();
        }}
      >
        <DialogContent>
          {assigningTicket ? (
            <>
              <DialogHeader>
                <DialogTitle>Assign {assigningTicket.ticketNumber}</DialogTitle>
                <DialogDescription className="line-clamp-2">
                  {assigningTicket.title}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                {departmentId === null ? (
                  <p role="alert" className="text-sm text-destructive">
                    No department is assigned to your account.
                  </p>
                ) : agentsQuery.isPending ? (
                  <LoadingState label="Loading agents" rows={2} />
                ) : agentsQuery.isError ? (
                  <ErrorState
                    title="Could not load department agents"
                    description={getErrorMessage(agentsQuery.error)}
                    onRetry={() => void agentsQuery.refetch()}
                  />
                ) : agents.length === 0 ? (
                  <EmptyState
                    title="No active agents"
                    description="Ask an administrator to add an active agent to your department."
                  />
                ) : (
                  <>
                    <label
                      htmlFor="assign-agent"
                      className="text-sm font-medium"
                    >
                      Assign to agent
                    </label>
                    <select
                      id="assign-agent"
                      value={selectedAgentId}
                      onChange={(event) =>
                        setSelectedAgentId(event.target.value)
                      }
                      className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <option value="">Select an agent</option>
                      {agents.map((agent) => (
                        <option key={agent.id} value={String(agent.id)}>
                          {agent.fullName}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeAssignDialog}
                  disabled={assignMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleAssign}
                  disabled={
                    !selectedAgentId ||
                    agentsQuery.isPending ||
                    agentsQuery.isError ||
                    assignMutation.isPending
                  }
                >
                  {assignMutation.isPending ? "Assigning..." : "Assign Ticket"}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
