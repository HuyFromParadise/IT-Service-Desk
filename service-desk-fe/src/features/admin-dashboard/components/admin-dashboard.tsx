"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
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
  Building2,
  CircleCheck,
  Download,
  Loader,
  RefreshCw,
  ShieldCheck,
  Tickets,
  TriangleExclamationPoint,
  UserPlus,
  Users,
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
  StatusBadge,
  type DataTableColumn,
  type DateRange,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TicketPriority } from "@/constants/ticket";
import { filterTicketsByDateRange } from "@/features/manager-dashboard/model";
import { useNow } from "@/features/manager-dashboard/use-now";
import { toApiError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  getAdminDashboard,
  getAdminTickets,
  getAdminUsers,
  getRecentAdminActivities,
} from "../api";
import {
  ADMIN_ALERT_REASON_LABELS,
  buildAdminActivityRows,
  buildAdminAlerts,
  buildAdminDashboardCsv,
  buildAdminDepartmentRows,
  buildAdminPriorityRows,
  buildAdminStatusRows,
  buildAdminVolumeSeries,
  hasActiveAdminRange,
  summarizeAdminDashboard,
  type AdminActivityRow,
  type AdminAlertRow,
  type AdminVolumeGranularity,
} from "../model";

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  LOW: "#9ca3af",
  MEDIUM: "#3b82f6",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const ALERT_COLUMNS: readonly DataTableColumn<AdminAlertRow>[] = [
  {
    id: "ticketNumber",
    header: "Ticket Number",
    cell: ({ ticket }) => (
      <Link
        href={`/admin/tickets?ticket=${ticket.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {ticket.ticketNumber}
      </Link>
    ),
  },
  {
    id: "title",
    header: "Subject",
    cell: ({ ticket }) => (
      <span className="line-clamp-2 max-w-64">{ticket.title}</span>
    ),
  },
  {
    id: "priority",
    header: "Priority",
    cell: ({ ticket }) => (
      <PriorityBadge priority={ticket.priority} showIcon={false} />
    ),
  },
  {
    id: "status",
    header: "Status",
    cell: ({ ticket }) => (
      <StatusBadge status={ticket.status} showIcon={false} />
    ),
  },
  {
    id: "assignedAgent",
    header: "Assigned Agent",
    cell: ({ ticket }) => ticket.assignedToName ?? "Unassigned",
  },
  {
    id: "slaDueAt",
    header: "SLA Deadline",
    cell: ({ ticket }) =>
      ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
  },
  {
    id: "reasons",
    header: "Reasons",
    cell: ({ reasons }) => (
      <div className="flex flex-wrap gap-1">
        {reasons.map((reason) => (
          <Badge key={reason} variant="outline">
            {ADMIN_ALERT_REASON_LABELS[reason]}
          </Badge>
        ))}
      </div>
    ),
  },
];

const ACTIVITY_COLUMNS: readonly DataTableColumn<AdminActivityRow>[] = [
  {
    id: "user",
    header: "User",
    cell: (row) => row.user,
  },
  {
    id: "action",
    header: "Action",
    cell: (row) => row.action,
  },
  {
    id: "entity",
    header: "Entity",
    cell: (row) => row.entity,
  },
  {
    id: "description",
    header: "Description",
    cell: (row) => <span className="line-clamp-2 max-w-72">{row.description}</span>,
  },
  {
    id: "createdAt",
    header: "Date and Time",
    cell: (row) => formatDateTime(row.createdAt),
  },
];

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

interface SummaryCardDefinition {
  key: string;
  title: string;
  value: string;
  icon: LucideIcon;
}

export function AdminDashboard() {
  const [range, setRange] = React.useState<DateRange>({ from: "", to: "" });
  const [granularity, setGranularity] =
    React.useState<AdminVolumeGranularity>("day");
  const granularityId = React.useId();

  const dashboardQuery = useQuery({
    queryKey: ["dashboard", "admin"],
    queryFn: ({ signal }) => getAdminDashboard({ signal }),
  });
  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["users", "admin", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const activityQuery = useQuery({
    queryKey: ["audit-logs", "admin", "recent"],
    queryFn: ({ signal }) => getRecentAdminActivities({ signal }),
  });

  const now = useNow(
    Math.max(
      dashboardQuery.dataUpdatedAt,
      ticketsQuery.dataUpdatedAt,
      usersQuery.dataUpdatedAt,
      activityQuery.dataUpdatedAt,
    ),
  );

  const isLoading =
    dashboardQuery.isPending ||
    ticketsQuery.isPending ||
    usersQuery.isPending ||
    activityQuery.isPending;
  const hasError =
    dashboardQuery.isError ||
    ticketsQuery.isError ||
    usersQuery.isError ||
    activityQuery.isError;
  const isFetching =
    dashboardQuery.isFetching ||
    ticketsQuery.isFetching ||
    usersQuery.isFetching ||
    activityQuery.isFetching;

  const tickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const users = React.useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const dashboard = dashboardQuery.data;

  const rangeActive = hasActiveAdminRange(range);
  const rangeInvalid = Boolean(
    range.from && range.to && range.from > range.to,
  );
  const scopedTickets = React.useMemo(
    () => filterTicketsByDateRange(tickets, range),
    [tickets, range],
  );

  const summary = React.useMemo(() => {
    if (!dashboard) {
      return {
        totalUsers: 0,
        activeUsers: 0,
        totalDepartments: 0,
        totalTickets: 0,
        openTickets: 0,
        resolvedTickets: 0,
        overdueTickets: 0,
        slaComplianceRate: null,
      };
    }
    return summarizeAdminDashboard({
      dashboard,
      tickets,
      users,
      range,
      now,
    });
  }, [dashboard, tickets, users, range, now]);

  const statusRows = React.useMemo(
    () => buildAdminStatusRows(scopedTickets),
    [scopedTickets],
  );
  const priorityRows = React.useMemo(
    () =>
      buildAdminPriorityRows(
        scopedTickets,
        rangeActive ? undefined : dashboard?.ticketsByPriority,
      ),
    [scopedTickets, rangeActive, dashboard],
  );
  const departmentRows = React.useMemo(
    () => buildAdminDepartmentRows(scopedTickets),
    [scopedTickets],
  );
  const volumeSeries = React.useMemo(
    () => buildAdminVolumeSeries(tickets, range, granularity),
    [tickets, range, granularity],
  );
  const alerts = React.useMemo(
    () => buildAdminAlerts(scopedTickets, now),
    [scopedTickets, now],
  );
  const activities = React.useMemo(
    () => buildAdminActivityRows(activityQuery.data ?? [], users),
    [activityQuery.data, users],
  );

  const summaryCards: SummaryCardDefinition[] = [
    {
      key: "totalUsers",
      title: "Total Users",
      value: String(summary.totalUsers),
      icon: Users,
    },
    {
      key: "activeUsers",
      title: "Active Users",
      value: String(summary.activeUsers),
      icon: UserPlus,
    },
    {
      key: "totalDepartments",
      title: "Total Departments",
      value: String(summary.totalDepartments),
      icon: Building2,
    },
    {
      key: "totalTickets",
      title: "Total Tickets",
      value: String(summary.totalTickets),
      icon: Tickets,
    },
    {
      key: "openTickets",
      title: "Open Tickets",
      value: String(summary.openTickets),
      icon: Loader,
    },
    {
      key: "resolvedTickets",
      title: "Resolved Tickets",
      value: String(summary.resolvedTickets),
      icon: CircleCheck,
    },
    {
      key: "overdueTickets",
      title: "Overdue Tickets",
      value: String(summary.overdueTickets),
      icon: TriangleExclamationPoint,
    },
    {
      key: "slaComplianceRate",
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
    void usersQuery.refetch();
    void activityQuery.refetch();
  };

  const refresh = () => {
    retry();
  };

  const handleExport = () => {
    try {
      const csv = buildAdminDashboardCsv({
        range,
        summary,
        statusRows,
        priorityRows,
        departmentRows,
        alerts,
        activities,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `admin-dashboard-${new Date()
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

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Overview of system activity and service desk performance.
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
            onClick={refresh}
            disabled={isLoading || isFetching}
          >
            <RefreshCw
              aria-hidden="true"
              className={isFetching ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExport}
            disabled={isLoading || hasError || rangeInvalid}
          >
            <Download aria-hidden="true" />
            Export Report
          </Button>
        </div>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load admin dashboard"
          description={getErrorMessage(
            dashboardQuery.error ??
              ticketsQuery.error ??
              usersQuery.error ??
              activityQuery.error,
          )}
          onRetry={retry}
        />
      ) : isLoading ? (
        <LoadingState label="Loading admin dashboard" rows={4} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">System summary</h2>
            <div
              role="region"
              aria-label="System summary"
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

          {scopedTickets.length === 0 ? (
            <EmptyState
              title={
                rangeInvalid
                  ? "Invalid date range"
                  : rangeActive
                    ? "No tickets in this period"
                    : "No tickets yet"
              }
              description={
                rangeInvalid
                  ? "The start date must be on or before the end date."
                  : rangeActive
                    ? "Adjust or clear the date range to see ticket activity, alerts and charts."
                    : "Tickets will appear here once they are created."
              }
            />
          ) : (
            <>
              <div className="grid min-w-0 gap-6 lg:grid-cols-2">
                <Card
                  role="region"
                  aria-label="Ticket Volume Over Time"
                  className="min-w-0"
                >
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <CardTitle>Ticket Volume Over Time</CardTitle>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={granularityId}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Granularity
                      </label>
                      <select
                        id={granularityId}
                        value={granularity}
                        onChange={(event) =>
                          setGranularity(
                            event.target.value as AdminVolumeGranularity,
                          )
                        }
                        className="h-8 rounded-lg border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                      </select>
                    </div>
                  </CardHeader>
                  <CardContent className="min-w-0">
                    <div
                      role="img"
                      aria-label="Line chart of created and resolved tickets over time"
                      className="h-56 w-full"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={volumeSeries}>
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
                          <Line
                            type="monotone"
                            dataKey="created"
                            name="Created"
                            stroke="#3b82f6"
                            strokeWidth={2}
                          />
                          <Line
                            type="monotone"
                            dataKey="resolved"
                            name="Resolved"
                            stroke="#22c55e"
                            strokeWidth={2}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <table className="sr-only">
                      <caption>Ticket Volume Over Time data</caption>
                      <thead>
                        <tr>
                          <th scope="col">Period</th>
                          <th scope="col">Created</th>
                          <th scope="col">Resolved</th>
                        </tr>
                      </thead>
                      <tbody>
                        {volumeSeries.map((point) => (
                          <tr key={point.key}>
                            <th scope="row">{point.label}</th>
                            <td>{point.created}</td>
                            <td>{point.resolved}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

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
                      aria-label="Bar chart of tickets by status"
                      className="h-56 w-full"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={statusRows}>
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
                        {statusRows.map((row) => (
                          <tr key={row.status}>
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
                      aria-label="Pie chart of tickets by priority"
                      className="h-56 w-full"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={priorityRows}
                            dataKey="count"
                            nameKey="label"
                            innerRadius={45}
                            outerRadius={75}
                          >
                            {priorityRows.map((row) => (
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
                        {priorityRows.map((row) => (
                          <tr key={row.priority}>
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
                  aria-label="Tickets by Department"
                  className="min-w-0"
                >
                  <CardHeader>
                    <CardTitle>Tickets by Department</CardTitle>
                  </CardHeader>
                  <CardContent className="min-w-0">
                    <div
                      role="img"
                      aria-label="Bar chart of tickets by department"
                      className="h-56 w-full"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={departmentRows}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis dataKey="name" fontSize={12} />
                          <YAxis
                            allowDecimals={false}
                            fontSize={12}
                            width={28}
                          />
                          <Tooltip />
                          <Bar dataKey="total" name="Total" fill="#3b82f6" />
                          <Bar dataKey="open" name="Open" fill="#f59e0b" />
                          <Bar
                            dataKey="resolved"
                            name="Resolved"
                            fill="#22c55e"
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <table className="sr-only">
                      <caption>Tickets by Department data</caption>
                      <thead>
                        <tr>
                          <th scope="col">Department</th>
                          <th scope="col">Total</th>
                          <th scope="col">Open</th>
                          <th scope="col">Resolved</th>
                        </tr>
                      </thead>
                      <tbody>
                        {departmentRows.map((row) => (
                          <tr key={row.key}>
                            <th scope="row">{row.name}</th>
                            <td>{row.total}</td>
                            <td>{row.open}</td>
                            <td>{row.resolved}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              </div>

              <Card
                role="region"
                aria-label="Critical Alerts"
                className="min-w-0"
              >
                <CardHeader>
                  <CardTitle>Critical Alerts</CardTitle>
                </CardHeader>
                <CardContent className="min-w-0">
                  <DataTable
                    columns={ALERT_COLUMNS}
                    data={alerts}
                    getRowId={(row) => String(row.ticket.id)}
                    caption="Critical alerts"
                    mobileTitle={({ ticket }) => (
                      <span className="font-medium">
                        {ticket.ticketNumber} — {ticket.title}
                      </span>
                    )}
                    empty={
                      <EmptyState
                        title="No critical alerts"
                        description="No critical, breached or unassigned active tickets."
                      />
                    }
                  />
                </CardContent>
              </Card>
            </>
          )}

          <Card
            role="region"
            aria-label="Recent Activities"
            className="min-w-0"
          >
            <CardHeader>
              <CardTitle>Recent Activities</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={ACTIVITY_COLUMNS}
                data={activities}
                getRowId={(row) => String(row.id)}
                caption="Recent activities"
                mobileTitle={(row) => (
                  <span className="font-medium">{row.action}</span>
                )}
                empty={
                  <EmptyState
                    title="No recent activity"
                    description="Administrative and ticket events will appear here."
                  />
                }
              />
            </CardContent>
          </Card>

          <Card role="region" aria-label="Quick Actions" className="min-w-0">
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/admin/users/new"
                  className={buttonVariants({ variant: "outline" })}
                >
                  <UserPlus aria-hidden="true" />
                  Create User
                </Link>
                <Link
                  href="/admin/departments/new"
                  className={buttonVariants({ variant: "outline" })}
                >
                  <Building2 aria-hidden="true" />
                  Create Department
                </Link>
                <Link
                  href="/admin/tickets"
                  className={buttonVariants({ variant: "outline" })}
                >
                  <Tickets aria-hidden="true" />
                  All Tickets
                </Link>
                <Link
                  href="/admin/sla"
                  className={buttonVariants({ variant: "outline" })}
                >
                  <ShieldCheck aria-hidden="true" />
                  SLA Policy
                </Link>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
