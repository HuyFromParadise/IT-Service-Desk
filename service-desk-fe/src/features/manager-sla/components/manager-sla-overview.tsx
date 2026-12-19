"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CircleAlert,
  Clock,
  Download,
  ShieldCheck,
  ShieldX,
  type LucideIcon,
} from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SlaBadge,
  StatCard,
  type DataTableColumn,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SLA_STATUSES,
  SLA_STATUS_META,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type SlaStatusValue,
  type TicketPriority,
} from "@/constants/ticket";
import { formatTimeRemaining } from "@/features/dashboard/agent-model";
import { AssignAgentDialog } from "@/features/manager-tickets/components/assign-agent-dialog";
import { formatDate } from "@/lib/format";
import { toApiError } from "@/lib/api-error";
import type { TicketResponse } from "@/types/api";
import { useNow } from "@/features/manager-dashboard/use-now";
import {
  buildSlaCsv,
  buildSlaRows,
  EMPTY_SLA_FILTERS,
  hasActiveSlaFilters,
  summarizeSlaTickets,
  type SlaFilters,
  type SlaTicketRow,
} from "../model";
import { useSlaData } from "./use-sla-data";

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

export interface ManagerSlaOverviewProps {
  /** `breached` renders the MGR-06 drill-down locked to breached tickets. */
  mode?: "overview" | "breached";
}

interface SummaryCardDefinition {
  key: string;
  title: string;
  value: number;
  icon: LucideIcon;
}

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function ManagerSlaOverview({ mode = "overview" }: ManagerSlaOverviewProps) {
  const queryClient = useQueryClient();
  const {
    departmentId,
    isPending,
    isError,
    error,
    refetch,
    agents,
    tickets,
    compliance,
    complianceUpdatedAt,
    ticketsUpdatedAt,
  } = useSlaData();

  const now = useNow(Math.max(ticketsUpdatedAt, complianceUpdatedAt));
  const [filters, setFilters] = React.useState<SlaFilters>(EMPTY_SLA_FILTERS);
  const [assigningTicket, setAssigningTicket] =
    React.useState<TicketResponse | null>(null);

  const isBreachedMode = mode === "breached";
  const effectiveFilters = React.useMemo<SlaFilters>(
    () =>
      isBreachedMode
        ? { ...filters, slaStatus: "BREACHED" }
        : filters,
    [filters, isBreachedMode],
  );

  const summary = React.useMemo(
    () => summarizeSlaTickets(tickets, compliance, now),
    [tickets, compliance, now],
  );
  const rows = React.useMemo(
    () => buildSlaRows(tickets, effectiveFilters, now),
    [tickets, effectiveFilters, now],
  );

  const updateFilter = (key: keyof SlaFilters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
  };

  const clearFilters = () => setFilters(EMPTY_SLA_FILTERS);

  const summaryCards: SummaryCardDefinition[] = [
    {
      key: "onTrack",
      title: "SLA On Track",
      value: summary.onTrack,
      icon: ShieldCheck,
    },
    {
      key: "atRisk",
      title: "SLA At Risk",
      value: summary.atRisk,
      icon: Clock,
    },
    {
      key: "breached",
      title: "SLA Breached",
      value: summary.breached,
      icon: ShieldX,
    },
    {
      key: "responseBreaches",
      title: "Response SLA Breaches",
      value: summary.responseBreaches,
      icon: CircleAlert,
    },
    {
      key: "resolutionBreaches",
      title: "Resolution SLA Breaches",
      value: summary.resolutionBreaches,
      icon: CircleAlert,
    },
  ];

  const handleAssigned = (updated: TicketResponse) => {
    queryClient.setQueryData<TicketResponse[]>(
      ["tickets", "manager", "department"],
      (current) =>
        current?.map((ticket) =>
          ticket.id === updated.id ? updated : ticket,
        ),
    );
    setAssigningTicket(null);
    void queryClient.invalidateQueries({ queryKey: ["dashboard", "manager"] });
    void queryClient.invalidateQueries({
      queryKey: ["tickets", "manager", "department"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["manager", "department-agent-roster"],
    });
    // Invalidate the whole reports prefix so SLA compliance and agent
    // performance snapshots both refresh after reassignment.
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
    void queryClient.invalidateQueries({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["ticket-detail", updated.id],
    });
  };

  const handleExport = () => {
    try {
      const csv = buildSlaCsv(rows, effectiveFilters, {
        priorityLabel: (value) =>
          TICKET_PRIORITY_META[value as TicketPriority]?.label ?? value,
        agentLabel: (value) =>
          value === "unassigned"
            ? "Unassigned"
            : (agents.find((agent) => String(agent.id) === value)?.fullName ??
              value),
        statusLabel: (value) =>
          SLA_STATUS_META[value as SlaStatusValue]?.label ?? value,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `sla-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("SLA report exported");
    } catch {
      toast.error("Could not export SLA report");
    }
  };

  const notifyHref = (ticket: TicketResponse): string | null => {
    if (ticket.assignedToId === null) return null;
    const agent = agents.find((item) => item.id === ticket.assignedToId);
    if (!agent?.email) return null;
    const subject = `SLA reminder: ${ticket.ticketNumber}`;
    const body = [
      `Hello ${agent.fullName},`,
      "",
      `Please review ${ticket.ticketNumber}: ${ticket.title}.`,
      ticket.slaDueAt
        ? `Current SLA deadline: ${ticket.slaDueAt}.`
        : "This ticket has no SLA deadline scheduled.",
    ].join("\n");
    return `mailto:${agent.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const columns: readonly DataTableColumn<SlaTicketRow>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      cell: ({ ticket }) => (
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
      id: "assignedAgent",
      header: "Assigned Agent",
      cell: ({ ticket }) => ticket.assignedToName ?? "Unassigned",
    },
    {
      id: "responseDeadline",
      header: "Response Deadline",
      // TicketResponse has no first-response deadline field yet; the backend
      // gap is shown explicitly instead of duplicating the resolution date.
      cell: () => (
        <span title="Not provided by the tickets API">
          —<span className="sr-only"> (not provided by the tickets API)</span>
        </span>
      ),
    },
    {
      id: "resolutionDeadline",
      header: "Resolution Deadline",
      cell: ({ ticket }) =>
        ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
    },
    {
      id: "timeRemaining",
      header: "Time Remaining",
      cell: ({ ticket, liveStatus }) => {
        if (liveStatus === "MET" || liveStatus === "N/A") return "—";
        return formatTimeRemaining(ticket.slaDueAt, now) ?? "—";
      },
    },
    {
      id: "slaStatus",
      header: "SLA Status",
      cell: ({ liveStatus }) => <SlaBadge status={liveStatus} />,
    },
  ];

  const renderActions = ({ ticket }: SlaTicketRow) => {
    const href = notifyHref(ticket);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Link
          href={`/manager/tickets?ticket=${ticket.id}`}
          aria-label={`View ticket ${ticket.ticketNumber}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          View
        </Link>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Reassign ticket ${ticket.ticketNumber}`}
          onClick={() => setAssigningTicket(ticket)}
        >
          Reassign
        </Button>
        {href ? (
          <a
            href={href}
            aria-label={`Notify agent ${ticket.assignedToName ?? ""} about ${ticket.ticketNumber}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            onClick={() =>
              toast.info("Opening your email client to notify the agent")
            }
          >
            Notify Agent
          </a>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled
            aria-label={`Notify agent for ${ticket.ticketNumber}`}
            title={
              ticket.assignedToId === null
                ? "Assign an agent before sending a reminder"
                : "Agent email is unavailable"
            }
          >
            Notify Agent
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {isBreachedMode ? "Breached Tickets" : "SLA Monitoring"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isBreachedMode
              ? "Tickets in your department that breached their resolution SLA target."
              : "Monitor SLA deadlines, live status and response or resolution breaches."}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleExport}
          disabled={isPending || isError || departmentId === null}
        >
          <Download aria-hidden="true" />
          Export CSV
        </Button>
      </header>

      {isError ? (
        <ErrorState
          title="Could not load SLA monitoring"
          description={errorMessage(error)}
          onRetry={refetch}
        />
      ) : isPending ? (
        <LoadingState label="Loading SLA monitoring" rows={5} />
      ) : departmentId === null ? (
        <EmptyState
          title="No department assigned"
          description="Managers need a department assignment to monitor SLA performance."
        />
      ) : (
        <>
          <section role="region" aria-label="SLA summary">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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

          <Card className="min-w-0">
            <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="sla-priority-filter">Priority</Label>
                <select
                  id="sla-priority-filter"
                  value={filters.priority}
                  onChange={(event) =>
                    updateFilter("priority", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All priorities</option>
                  {TICKET_PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {TICKET_PRIORITY_META[priority].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sla-agent-filter">Agent</Label>
                <select
                  id="sla-agent-filter"
                  value={filters.assignedToId}
                  onChange={(event) =>
                    updateFilter("assignedToId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All agents</option>
                  <option value="unassigned">Unassigned</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={String(agent.id)}>
                      {agent.fullName}
                    </option>
                  ))}
                </select>
              </div>

              {isBreachedMode ? null : (
                <div className="space-y-1.5">
                  <Label htmlFor="sla-status-filter">SLA Status</Label>
                  <select
                    id="sla-status-filter"
                    value={filters.slaStatus}
                    onChange={(event) =>
                      updateFilter("slaStatus", event.target.value)
                    }
                    className={NATIVE_SELECT_CLASS}
                  >
                    <option value="">All SLA statuses</option>
                    {SLA_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {SLA_STATUS_META[status].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="sla-deadline-from">Deadline from</Label>
                <Input
                  id="sla-deadline-from"
                  type="date"
                  value={filters.deadlineFrom}
                  onChange={(event) =>
                    updateFilter("deadlineFrom", event.target.value)
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sla-deadline-to">Deadline to</Label>
                <Input
                  id="sla-deadline-to"
                  type="date"
                  value={filters.deadlineTo}
                  onChange={(event) =>
                    updateFilter("deadlineTo", event.target.value)
                  }
                />
              </div>

              {hasActiveSlaFilters(filters) ? (
                <div className="flex items-end sm:col-span-2 lg:col-span-3 xl:col-span-5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card role="region" aria-label="SLA Ticket Table" className="min-w-0">
            <CardHeader>
              <CardTitle>SLA Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={columns}
                data={rows}
                getRowId={({ ticket }) => String(ticket.id)}
                caption="SLA tickets"
                rowActions={renderActions}
                actionsHeader="Actions"
                mobileTitle={({ ticket }) => (
                  <span className="font-medium">
                    {ticket.ticketNumber} — {ticket.title}
                  </span>
                )}
                empty={
                  <EmptyState
                    title="No tickets match these SLA filters"
                    description="Adjust or clear the filters above to see more tickets."
                  />
                }
              />
            </CardContent>
          </Card>
        </>
      )}

      {assigningTicket ? (
        <AssignAgentDialog
          ticket={assigningTicket}
          departmentTickets={tickets}
          onClose={() => setAssigningTicket(null)}
          onAssigned={handleAssigned}
        />
      ) : null}
    </div>
  );
}
