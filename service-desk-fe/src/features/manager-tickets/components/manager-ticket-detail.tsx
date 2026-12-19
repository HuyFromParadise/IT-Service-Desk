"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SlaBadge,
  StatusBadge,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getTicket, getTicketHistory } from "@/features/ticket-detail/api";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketHistoryResponse } from "@/types/api";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function formatHistoryAction(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

interface ManagerTicketDetailProps {
  ticketId: number;
}

/**
 * Read-only manager view opened from the MGR-02 table (View Details / View
 * History). Action flows (assignment, priority) stay in the department list
 * for Day 17 and are expanded in later manager screens.
 */
export function ManagerTicketDetail({ ticketId }: ManagerTicketDetailProps) {
  const ticketKey = ["ticket-detail", ticketId, "ticket"] as const;
  const historyKey = ["ticket-detail", ticketId, "history"] as const;

  const ticketQuery = useQuery({
    queryKey: ticketKey,
    queryFn: () => getTicket(ticketId),
  });
  const historyQuery = useQuery({
    queryKey: historyKey,
    queryFn: () => getTicketHistory(ticketId),
  });

  const ticket = ticketQuery.data;
  const history: TicketHistoryResponse[] = historyQuery.data ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/manager/tickets"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to department tickets
        </Link>
      </div>

      {ticketQuery.isError ? (
        <ErrorState
          title="Could not load ticket"
          description={errorMessage(ticketQuery.error)}
          onRetry={() => void ticketQuery.refetch()}
        />
      ) : ticketQuery.isPending || !ticket ? (
        <LoadingState label="Loading ticket details" rows={5} />
      ) : (
        <>
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                {ticket.ticketNumber}
              </h1>
              <PriorityBadge priority={ticket.priority} showIcon={false} />
              <StatusBadge status={ticket.status} showIcon={false} />
              {ticket.slaStatus ? (
                <SlaBadge status={ticket.slaStatus} showIcon={false} />
              ) : null}
            </div>
            <p className="text-lg font-medium">{ticket.title}</p>
          </header>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Ticket Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {ticket.description}
              </p>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className="font-medium">
                    {ticket.categoryName ?? "—"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Department</dt>
                  <dd className="font-medium">
                    {ticket.departmentName ?? "—"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Created By</dt>
                  <dd className="font-medium">
                    {ticket.createdByName ?? "—"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Assigned Agent</dt>
                  <dd className="font-medium">
                    {ticket.assignedToName ?? "Unassigned"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Created At</dt>
                  <dd className="font-medium">
                    {formatDate(ticket.createdAt)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Updated At</dt>
                  <dd className="font-medium">
                    {formatDate(ticket.updatedAt)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">SLA Deadline</dt>
                  <dd className="font-medium">
                    {ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <section
            id="ticket-history"
            aria-labelledby="ticket-history-heading"
          >
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle id="ticket-history-heading">Ticket History</CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                {historyQuery.isError ? (
                  <ErrorState
                    title="Could not load ticket history"
                    description={errorMessage(historyQuery.error)}
                    onRetry={() => void historyQuery.refetch()}
                  />
                ) : historyQuery.isPending ? (
                  <LoadingState label="Loading ticket history" rows={3} />
                ) : history.length === 0 ? (
                  <EmptyState
                    title="No history recorded yet"
                    description="Changes to this ticket will appear here."
                  />
                ) : (
                  <ol className="space-y-3">
                    {history.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-lg border p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">
                            {formatHistoryAction(entry.actionType)}
                          </p>
                          <time
                            dateTime={entry.createdAt}
                            className="text-xs text-muted-foreground"
                          >
                            {formatDate(entry.createdAt)}
                          </time>
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          {entry.changedByName ?? "System"}
                          {entry.fieldName
                            ? ` · ${entry.fieldName}`
                            : ""}
                          {entry.oldValue || entry.newValue
                            ? `: ${entry.oldValue ?? "—"} → ${
                                entry.newValue ?? "—"
                              }`
                            : ""}
                        </p>
                        {entry.note ? (
                          <p className="mt-1">Note: {entry.note}</p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
