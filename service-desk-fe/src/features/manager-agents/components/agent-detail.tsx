"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CircleCheck,
  Clock,
  Loader,
  ShieldCheck,
  Tickets,
  TriangleExclamationPoint,
  UserRound,
} from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SlaBadge,
  StatCard,
  StatusBadge,
  UserAvatar,
  type DataTableColumn,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
} from "@/constants/ticket";
import { useNow } from "@/features/manager-dashboard/use-now";
import { formatDurationHours } from "@/features/manager-dashboard/model";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketResponse, UserStatus } from "@/types/api";
import { buildAgentStats, findAgentById } from "../model";
import { useManagerAgentData } from "./use-manager-agent-data";

const USER_STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  LOCKED: "Locked",
};

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function TicketNumberLink({ ticket }: { ticket: TicketResponse }) {
  return (
    <Link
      href={`/manager/tickets?ticket=${ticket.id}`}
      className="font-medium underline-offset-4 hover:underline"
    >
      {ticket.ticketNumber}
    </Link>
  );
}

interface AgentDetailProps {
  agentId: number;
}

/**
 * MGR-04 agent detail: personal info, active workload, SLA compliance,
 * performance statistics, current and recently resolved tickets.
 */
export function AgentDetail({ agentId }: AgentDetailProps) {
  const {
    departmentId,
    departmentName,
    isPending,
    isError,
    error,
    refetch,
    agents,
    tickets,
    ticketsQuery,
  } = useManagerAgentData();

  const now = useNow(ticketsQuery.dataUpdatedAt);
  const agent = findAgentById(agents, agentId);
  const stats = React.useMemo(
    () => (agent ? buildAgentStats(agent, tickets, now) : null),
    [agent, tickets, now],
  );

  const activeColumns: readonly DataTableColumn<TicketResponse>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      cell: (ticket) => <TicketNumberLink ticket={ticket} />,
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
      cell: (ticket) => (
        <StatusBadge status={ticket.status} showIcon={false} />
      ),
    },
    {
      id: "sla",
      header: "SLA",
      cell: (ticket) =>
        ticket.slaStatus ? (
          <SlaBadge status={ticket.slaStatus} showIcon={false} />
        ) : (
          "—"
        ),
    },
    {
      id: "slaDueAt",
      header: "SLA Deadline",
      cell: (ticket) => (ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—"),
    },
  ];

  const resolvedColumns: readonly DataTableColumn<TicketResponse>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      cell: (ticket) => <TicketNumberLink ticket={ticket} />,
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
      id: "resolvedAt",
      header: "Resolved At",
      cell: (ticket) =>
        ticket.resolvedAt ? formatDate(ticket.resolvedAt) : "—",
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/manager/agents"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to agents
        </Link>
      </div>

      {isError ? (
        <ErrorState
          title="Could not load agent details"
          description={errorMessage(error)}
          onRetry={refetch}
        />
      ) : isPending ? (
        <LoadingState label="Loading agent details" rows={6} />
      ) : departmentId === null ? (
        <EmptyState
          icon={UserRound}
          title="No department assigned"
          description="Managers need a department assignment to view agents."
        />
      ) : !agent || !stats ? (
        <EmptyState
          icon={UserRound}
          title="Agent not found"
          description="This agent is not part of your department."
          action={
            <Link
              href="/manager/agents"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Back to agents
            </Link>
          }
        />
      ) : (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar name={agent.fullName} size="lg" decorative />
              <div className="min-w-0 space-y-1">
                <h1 className="truncate text-2xl font-semibold tracking-tight">
                  {agent.fullName}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {USER_STATUS_LABELS[agent.status] ?? agent.status} ·{" "}
                  {agent.departmentName ?? departmentName ?? "No department"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/manager/tickets?assignedToId=${agent.id}`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                View Assigned Tickets
              </Link>
              <Link
                href={`/manager/workload?agentId=${agent.id}`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                View Agent Performance
              </Link>
              <Link
                href="/manager/assignments"
                className={cn(buttonVariants({ size: "sm" }))}
              >
                Assign Ticket
              </Link>
            </div>
          </header>

          <section role="region" aria-label="Agent performance">
            <h2 className="sr-only">Agent performance</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                title="Assigned Tickets"
                value={stats.assignedTickets}
                icon={Tickets}
              />
              <StatCard
                title="In Progress"
                value={stats.inProgressTickets}
                icon={Loader}
              />
              <StatCard
                title="Resolved"
                value={stats.resolvedTickets}
                icon={CircleCheck}
              />
              <StatCard
                title="Overdue"
                value={stats.overdueTickets}
                icon={TriangleExclamationPoint}
              />
              <StatCard
                title="Avg Resolution Time"
                value={formatDurationHours(stats.averageResolutionHours)}
                icon={Clock}
              />
              <StatCard
                title="SLA Compliance"
                value={
                  stats.sla.complianceRate === null
                    ? "—"
                    : `${stats.sla.complianceRate}%`
                }
                icon={ShieldCheck}
              />
            </div>
          </section>

          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Full Name</dt>
                    <dd className="font-medium">{agent.fullName}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Email</dt>
                    <dd className="truncate font-medium">{agent.email}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Employee Code</dt>
                    <dd className="font-medium">—</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Department</dt>
                    <dd className="font-medium">
                      {agent.departmentName ?? departmentName ?? "—"}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Account Status</dt>
                    <dd className="font-medium">
                      {USER_STATUS_LABELS[agent.status] ?? agent.status}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Role</dt>
                    <dd className="font-medium">Agent</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Active Workload</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="font-medium">
                  {stats.activeTickets} active tickets
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      By Priority
                    </h3>
                    <ul
                      aria-label="Active tickets by priority"
                      className="space-y-1"
                    >
                      {TICKET_PRIORITIES.map((priority) => (
                        <li
                          key={priority}
                          className="flex items-center justify-between gap-2"
                        >
                          <span>{TICKET_PRIORITY_META[priority].label}</span>
                          <span className="tabular-nums">
                            {stats.priorityCounts[priority]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      By Status
                    </h3>
                    <ul
                      aria-label="Active tickets by status"
                      className="space-y-1"
                    >
                      {TICKET_STATUSES.map((status) => (
                        <li
                          key={status}
                          className="flex items-center justify-between gap-2"
                        >
                          <span>{TICKET_STATUS_META[status].label}</span>
                          <span className="tabular-nums">
                            {stats.statusCounts[status]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>SLA Compliance Overview</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              {stats.sla.trackedTickets === 0 ? (
                <EmptyState
                  title="No SLA-tracked tickets yet"
                  description="SLA compliance appears once this agent has tickets with an SLA deadline."
                />
              ) : (
                <div className="space-y-3 text-sm">
                  <p className="font-medium">
                    Met {stats.sla.metTickets} of {stats.sla.trackedTickets}{" "}
                    tracked tickets ({stats.sla.complianceRate}%)
                  </p>
                  <dl className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Tracked Tickets</dt>
                      <dd className="font-medium tabular-nums">
                        {stats.sla.trackedTickets}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Met</dt>
                      <dd className="font-medium tabular-nums">
                        {stats.sla.metTickets}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Breached</dt>
                      <dd className="font-medium tabular-nums">
                        {stats.sla.breachedTickets}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Current Assigned Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={activeColumns}
                data={stats.activeTicketList}
                getRowId={(ticket) => String(ticket.id)}
                caption="current assigned tickets"
                empty={
                  <EmptyState
                    title="No active assigned tickets"
                    description="Active tickets assigned to this agent will appear here."
                  />
                }
              />
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Recently Resolved Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={resolvedColumns}
                data={stats.recentlyResolved}
                getRowId={(ticket) => String(ticket.id)}
                caption="recently resolved tickets"
                empty={
                  <EmptyState
                    title="No resolved tickets yet"
                    // TicketResponse has no resolver field, so attribution is
                    // by current assignee; keep the copy accurate.
                    description="Tickets assigned to this agent that are resolved or closed will appear here."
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
