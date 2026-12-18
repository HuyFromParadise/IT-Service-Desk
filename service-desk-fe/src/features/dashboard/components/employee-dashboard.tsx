"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Archive,
  CircleCheck,
  CircleDot,
  Clock,
  Loader,
  Plus,
  Sparkles,
  Tickets,
  type LucideIcon,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { buttonVariants } from "@/components/ui/button";
import {
  formatDate,
  formatLongDate,
  formatRelativeTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import type { RecentActivityDto, TicketResponse } from "@/types/api";
import { getEmployeeDashboard, getMyDashboardTickets } from "../api";
import { describeActivity } from "../activity";
import { countTicketsByDashboardStatus } from "../summary";

const RECENT_TICKET_LIMIT = 5;

function ticketHref(ticketId: number): string {
  return `/employee/my-requests?ticket=${ticketId}`;
}

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return undefined;
}

const TICKET_COLUMNS: readonly DataTableColumn<TicketResponse>[] = [
  {
    id: "ticketNumber",
    header: "Ticket Number",
    cell: (ticket) => (
      <Link
        href={ticketHref(ticket.id)}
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
    id: "category",
    header: "Category",
    cell: (ticket) => ticket.categoryName ?? "—",
  },
  {
    id: "priority",
    header: "Priority",
    cell: (ticket) => <PriorityBadge priority={ticket.priority} showIcon={false} />,
  },
  {
    id: "status",
    header: "Status",
    cell: (ticket) => <StatusBadge status={ticket.status} showIcon={false} />,
  },
  {
    id: "assignedAgent",
    header: "Assigned Agent",
    cell: (ticket) => ticket.assignedToName ?? "Unassigned",
  },
  {
    id: "createdAt",
    header: "Created Date",
    cell: (ticket) => formatDate(ticket.createdAt),
  },
  {
    id: "updatedAt",
    header: "Last Updated",
    cell: (ticket) => formatRelativeTime(ticket.updatedAt),
  },
];

const SUMMARY_CARDS: readonly {
  key: string;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "total", title: "Total My Tickets", icon: Tickets },
  { key: "new", title: "New Tickets", icon: Sparkles },
  { key: "inProgress", title: "In Progress", icon: Loader },
  { key: "waiting", title: "Waiting for My Response", icon: Clock },
  { key: "resolved", title: "Resolved", icon: CircleCheck },
  { key: "closed", title: "Closed", icon: Archive },
];

const HELP_TOPICS: readonly { title: string; body: string }[] = [
  {
    title: "How to create a support ticket",
    body: "Choose a clear subject, the closest category and a priority that reflects the impact. Describe what you were doing, what happened and any error message you saw.",
  },
  {
    title: "How to respond to IT agents",
    body: "Reply promptly when a ticket is waiting for your response. Add answers as comments and attach screenshots or logs that help the agent reproduce the issue.",
  },
  {
    title: "How to track ticket progress",
    body: "Use My Requests to see status changes, agent assignments and SLA targets. You will also see every update in the Recent Activity panel on this dashboard.",
  },
  {
    title: "IT support guidelines",
    body: "Use one ticket per issue, keep replies inside the ticket thread and never share passwords. Mark the issue as resolved only after you confirm the fix works.",
  },
];

function panelHeadingId(id: string): string {
  return `${id}-heading`;
}

export function EmployeeDashboard() {
  const user = useAuthStore((state) => state.user);

  const summaryQuery = useQuery({
    queryKey: ["dashboard", "employee"],
    queryFn: getEmployeeDashboard,
  });

  const ticketsQuery = useQuery({
    queryKey: ["dashboard", "employee", "tickets"],
    queryFn: getMyDashboardTickets,
  });

  const isLoading = summaryQuery.isPending || ticketsQuery.isPending;
  const error = summaryQuery.error ?? ticketsQuery.error;
  const hasError = summaryQuery.isError || ticketsQuery.isError;

  const summary = summaryQuery.data;
  const tickets = ticketsQuery.data ?? [];
  const counts = countTicketsByDashboardStatus(tickets);
  const recentTickets = tickets.slice(0, RECENT_TICKET_LIMIT);
  const recentActivity = summary?.recentActivity ?? [];

  const cardValues: Record<string, number> = {
    total: summary?.myTotalTickets ?? 0,
    new: counts.NEW,
    inProgress: counts.IN_PROGRESS,
    waiting: counts.WAITING_FOR_EMPLOYEE,
    resolved: counts.RESOLVED,
    closed: counts.CLOSED,
  };

  const retry = () => {
    void summaryQuery.refetch();
    void ticketsQuery.refetch();
  };

  const fullName = user?.fullName?.trim() || "there";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome back, {fullName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {formatLongDate(new Date())}
          </p>
        </div>
        <Link
          href="/employee/create-ticket"
          className={cn(buttonVariants({ size: "lg" }), "gap-2")}
        >
          <Plus className="size-4" aria-hidden="true" />
          Create New Ticket
        </Link>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load your dashboard"
          description={errorMessage(error)}
          onRetry={retry}
        />
      ) : isLoading ? (
        <LoadingState label="Loading dashboard" rows={4} />
      ) : (
        <>
          <section>
            <h2 id={panelHeadingId("summary")} className="sr-only">
              Ticket summary
            </h2>
            <div
              role="region"
              aria-label="Ticket summary"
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

          <div className="space-y-6">
            <section className="min-w-0">
              <Card role="region" aria-label="My Recent Tickets" className="min-w-0">
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle id={panelHeadingId("recent-tickets")}>
                    My Recent Tickets
                  </CardTitle>
                  <Link
                    href="/employee/my-requests"
                    className="text-sm font-medium underline-offset-4 hover:underline"
                  >
                    View all
                  </Link>
                </CardHeader>
                <CardContent>
                    <DataTable
                      columns={TICKET_COLUMNS}
                      data={recentTickets}
                      getRowId={(ticket) => String(ticket.id)}
                      caption="My recent tickets"
                      empty={
                        <EmptyState
                          title="No tickets yet"
                          description="Create a ticket to get help from the IT team."
                          action={
                            <Link
                              href="/employee/create-ticket"
                              className={buttonVariants({ size: "sm" })}
                            >
                              Create your first ticket
                            </Link>
                          }
                        />
                      }
                      rowActions={(ticket) => (
                        <Link
                          href={ticketHref(ticket.id)}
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
                          {ticket.ticketNumber} · {ticket.title}
                        </span>
                      )}
                      actionsHeader="Actions"
                    />
                </CardContent>
              </Card>
            </section>

            <div className="grid min-w-0 gap-6 lg:grid-cols-2">
              <section>
                <Card>
                  <CardHeader>
                    <CardTitle id={panelHeadingId("recent-activity")}>
                      Recent Activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div role="region" aria-label="Recent Activity">
                      {recentActivity.length === 0 ? (
                        <EmptyState
                          title="No recent activity"
                          description="Updates on your tickets will appear here."
                          icon={CircleDot}
                        />
                      ) : (
                        <ul className="space-y-3">
                          {recentActivity.map((item) => (
                            <ActivityItem key={item.historyId} item={item} />
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </section>

              <section>
                <Card>
                  <CardHeader>
                    <CardTitle id={panelHeadingId("helpful-info")}>
                      Helpful Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div role="region" aria-label="Helpful Information">
                      <ul className="space-y-4">
                        {HELP_TOPICS.map((topic) => (
                          <li key={topic.title} className="space-y-1">
                            <h3 className="text-sm font-medium">
                              {topic.title}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {topic.body}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ActivityItem({ item }: { item: RecentActivityDto }) {
  const { label, detail } = describeActivity(item);
  const title = item.ticketTitle?.trim();
  const linkLabel = title
    ? `${item.ticketNumber} · ${title}`
    : item.ticketNumber;

  return (
    <li className="rounded-lg border p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">{label}</p>
        <time
          dateTime={item.createdAt}
          className="shrink-0 text-xs text-muted-foreground"
        >
          {formatRelativeTime(item.createdAt)}
        </time>
      </div>
      <p className="mt-1 text-muted-foreground">{detail}</p>
      <Link
        href={ticketHref(item.ticketId)}
        aria-label={linkLabel}
        className="mt-2 inline-block text-xs font-medium underline-offset-4 hover:underline"
      >
        {item.ticketNumber}
      </Link>
    </li>
  );
}
