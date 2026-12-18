"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CircleCheck,
  Clock,
  Loader,
  RefreshCw,
  Sparkles,
  Tickets,
  TriangleExclamationPoint,
  type LucideIcon,
} from "lucide-react";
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
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatCard,
  StatusBadge,
  type DataTableColumn,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type TicketPriority,
} from "@/constants/ticket";
import { formatDate, formatLongDate } from "@/lib/format";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { getNotifications } from "@/features/notifications/api";
import { useAuthStore } from "@/stores/auth-store";
import type { TicketResponse } from "@/types/api";
import {
  getAgentDashboard,
  getAssignedDashboardTickets,
} from "../api";
import {
  buildAgentAlerts,
  buildResolutionTrend,
  countTicketsByAgentPriority,
  countTicketsByAgentStatus,
  formatTimeRemaining,
  getPendingAgentTasks,
  isResolvedToday,
} from "../agent-model";

const SUMMARY_CARDS: readonly {
  key: string;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "assigned", title: "My Assigned Tickets", icon: Tickets },
  { key: "new", title: "New Assigned Tickets", icon: Sparkles },
  { key: "inProgress", title: "In Progress", icon: Loader },
  { key: "waiting", title: "Waiting for Employee", icon: Clock },
  { key: "resolvedToday", title: "Resolved Today", icon: CircleCheck },
  { key: "overdue", title: "Overdue Tickets", icon: TriangleExclamationPoint },
];

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  LOW: "#9ca3af",
  MEDIUM: "#3b82f6",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const PENDING_COLUMNS: readonly DataTableColumn<TicketResponse>[] = [
  {
    id: "ticketNumber",
    header: "Ticket Number",
    cell: (ticket) => (
      <Link
        href={`/agent/my-tickets?ticket=${ticket.id}`}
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
    id: "status",
    header: "Status",
    cell: (ticket) => <StatusBadge status={ticket.status} showIcon={false} />,
  },
  {
    id: "createdAt",
    header: "Created",
    cell: (ticket) => formatDate(ticket.createdAt),
  },
  {
    id: "slaDueAt",
    header: "SLA Deadline",
    cell: (ticket) =>
      ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
  },
  {
    id: "timeRemaining",
    header: "Time Remaining",
    cell: (ticket) => formatTimeRemaining(ticket.slaDueAt) ?? "—",
  },
];

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function AgentDashboard() {
  const user = useAuthStore((state) => state.user);
  const now = new Date();

  const summaryQuery = useQuery({
    queryKey: ["dashboard", "agent"],
    queryFn: getAgentDashboard,
  });
  const ticketsQuery = useQuery({
    queryKey: ["dashboard", "agent", "tickets"],
    queryFn: getAssignedDashboardTickets,
  });
  const repliesQuery = useQuery({
    queryKey: ["dashboard", "agent", "replies"],
    queryFn: () => getNotifications({ page: 0, size: 20 }),
  });

  const isLoading = summaryQuery.isPending || ticketsQuery.isPending;
  const hasError = summaryQuery.isError || ticketsQuery.isError;

  const summary = summaryQuery.data;
  const tickets = ticketsQuery.data ?? [];
  const statusCounts = countTicketsByAgentStatus(tickets);
  const priorityCounts = countTicketsByAgentPriority(tickets);
  const trend = buildResolutionTrend(tickets, now);
  const pendingTasks = getPendingAgentTasks(tickets, now);
  const alerts = buildAgentAlerts(
    tickets,
    repliesQuery.data?.content ?? [],
    now,
  );

  const retry = () => {
    void summaryQuery.refetch();
    void ticketsQuery.refetch();
  };

  const refresh = () => {
    void summaryQuery.refetch();
    void ticketsQuery.refetch();
    void repliesQuery.refetch();
  };

  const fullName = user?.fullName?.trim() || "there";
  const cardValues: Record<string, number> = {
    assigned: summary?.assignedTickets ?? 0,
    new: statusCounts.NEW,
    inProgress: summary?.inProgressTickets ?? 0,
    waiting: statusCounts.WAITING_FOR_EMPLOYEE,
    resolvedToday: tickets.filter((ticket) => isResolvedToday(ticket, now))
      .length,
    overdue: summary?.overdueAssignedTickets ?? 0,
  };

  const statusData = TICKET_STATUSES.map((status) => ({
    label: TICKET_STATUS_META[status].label,
    count: statusCounts[status],
  }));
  const priorityData = TICKET_PRIORITIES.map((priority) => ({
    priority,
    label: TICKET_PRIORITY_META[priority].label,
    count: priorityCounts[priority],
  }));

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome back, {fullName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {formatLongDate(now)}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={refresh}
          aria-label="Refresh dashboard"
        >
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load your dashboard"
          description={errorMessage(summaryQuery.error ?? ticketsQuery.error)}
          onRetry={retry}
        />
      ) : isLoading ? (
        <LoadingState label="Loading dashboard" rows={4} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">Workload summary</h2>
            <div
              role="region"
              aria-label="Workload summary"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              {SUMMARY_CARDS.map((card) => (
                <StatCard
                  key={card.key}
                  title={card.title}
                  value={cardValues[card.key]}
                  icon={card.icon}
                />
              ))}
            </div>
          </section>

          <div className="grid min-w-0 gap-6 lg:grid-cols-3">
            <Card
              role="region"
              aria-label="My Tickets by Status"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>My Tickets by Status</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Bar chart of my tickets by status"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Bar dataKey="count" name="Tickets" fill="#3b82f6" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>My Tickets by Status data</caption>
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
              aria-label="My Tickets by Priority"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>My Tickets by Priority</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Pie chart of my tickets by priority"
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
                  <caption>My Tickets by Priority data</caption>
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
              aria-label="Weekly Resolution Trend"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Weekly Resolution Trend</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <div
                  role="img"
                  aria-label="Line chart of weekly resolution trend"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="count"
                        name="Resolved"
                        stroke="#22c55e"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Weekly Resolution Trend data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Resolved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trend.map((bucket) => (
                      <tr key={bucket.key}>
                        <th scope="row">{bucket.label}</th>
                        <td>{bucket.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Pending Tasks</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                {pendingTasks.length === 0 ? (
                  <EmptyState
                    title="No pending tasks"
                    description="Active tickets assigned to you will appear here."
                  />
                ) : (
                  <DataTable
                    columns={PENDING_COLUMNS}
                    data={pendingTasks}
                    getRowId={(ticket) => String(ticket.id)}
                    caption="Pending tasks"
                    rowActions={(ticket) => (
                      <Link
                        href={`/agent/my-tickets?ticket=${ticket.id}`}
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
                    actionsHeader="Actions"
                  />
                )}
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-6">
              {alerts.length > 0 ? (
                <Card role="region" aria-label="Important Alerts">
                  <CardHeader>
                    <CardTitle>Important Alerts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-3">
                      {alerts.map((alert) => (
                        <li
                          key={`${alert.kind}-${alert.ticketId ?? alert.title}`}
                          className="rounded-lg border p-3 text-sm"
                        >
                          {alert.href ? (
                            <Link
                              href={alert.href}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {alert.title}
                            </Link>
                          ) : (
                            <p className="font-medium">{alert.title}</p>
                          )}
                          <p className="mt-1 text-muted-foreground">
                            {alert.message}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    role="region"
                    aria-label="Quick Actions"
                    className="flex flex-col gap-2"
                  >
                    <Link
                      href="/agent/my-tickets"
                      className={cn(buttonVariants({ variant: "outline" }), "justify-start gap-2")}
                    >
                      <Tickets aria-hidden="true" />
                      View My Tickets
                    </Link>
                    <Link
                      href="/agent/my-tickets?priority=CRITICAL"
                      className={cn(buttonVariants({ variant: "outline" }), "justify-start gap-2")}
                    >
                      <TriangleExclamationPoint aria-hidden="true" />
                      Open Critical Tickets
                    </Link>
                    <Link
                      href="/notifications"
                      className={cn(buttonVariants({ variant: "outline" }), "justify-start gap-2")}
                    >
                      <Bell aria-hidden="true" />
                      View Notifications
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
