"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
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
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import { getDepartmentTickets } from "../api";
import { AssignAgentDialog } from "./assign-agent-dialog";
import {
  DEPARTMENT_TICKETS_QUERY_KEY,
  DEPARTMENT_TICKETS_QUERY_PREFIX,
} from "./manager-department-tickets";

const ACTIVE_STATUSES: ReadonlySet<string> = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

function isActiveTicket(ticket: TicketResponse): boolean {
  return ACTIVE_STATUSES.has(ticket.status);
}

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function ManagerAssignments() {
  const queryClient = useQueryClient();
  const [assigningTicket, setAssigningTicket] =
    React.useState<TicketResponse | null>(null);

  const ticketsQuery = useQuery({
    queryKey: DEPARTMENT_TICKETS_QUERY_KEY,
    queryFn: ({ signal }) => getDepartmentTickets({ signal }),
  });

  const allTickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const activeTickets = React.useMemo(
    () => allTickets.filter(isActiveTicket),
    [allTickets],
  );

  const handleAssigned = (updated: TicketResponse) => {
    queryClient.setQueryData<TicketResponse[]>(
      DEPARTMENT_TICKETS_QUERY_KEY,
      (current) =>
        current?.map((ticket) =>
          ticket.id === updated.id ? updated : ticket,
        ),
    );
    setAssigningTicket(null);
    void queryClient.invalidateQueries({
      queryKey: ["dashboard", "manager"],
    });
    void queryClient.invalidateQueries({
      queryKey: DEPARTMENT_TICKETS_QUERY_PREFIX,
    });
    void queryClient.invalidateQueries({
      queryKey: ["manager", "department-agent-roster"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["ticket-detail", updated.id],
    });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  };

  const columns: DataTableColumn<TicketResponse>[] = [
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
      id: "status",
      header: "Status",
      cell: (ticket) => <StatusBadge status={ticket.status} />,
    },
    {
      id: "category",
      header: "Category",
      cell: (ticket) => ticket.categoryName ?? "Not set",
    },
    {
      id: "assignedAgent",
      header: "Assigned Agent",
      cell: (ticket) => ticket.assignedToName ?? "Unassigned",
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Assign Tickets
          </h1>
          <p className="text-sm text-muted-foreground">
            Assign or reassign active department tickets to available agents.
          </p>
        </div>
        <Link
          href="/manager/assignments/history"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Assignment History
        </Link>
      </header>

      {ticketsQuery.isError ? (
        <ErrorState
          title="Could not load department tickets"
          description={errorMessage(ticketsQuery.error)}
          onRetry={() => void ticketsQuery.refetch()}
        />
      ) : ticketsQuery.isPending ? (
        <LoadingState label="Loading department tickets" rows={6} />
      ) : activeTickets.length === 0 ? (
        <EmptyState
          title="No active tickets to assign"
          description="Resolved, closed or cancelled tickets cannot be assigned."
        />
      ) : (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Tickets Available for Assignment</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <DataTable
              columns={columns}
              data={activeTickets}
              getRowId={(ticket) => String(ticket.id)}
              caption="Tickets available for assignment"
              actionsHeader="Actions"
              rowActions={(ticket) => {
                const isReassign = ticket.assignedToId !== null;
                return (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={`${isReassign ? "Reassign" : "Assign"} ticket ${
                      ticket.ticketNumber
                    }`}
                    onClick={() => setAssigningTicket(ticket)}
                  >
                    {isReassign ? "Reassign" : "Assign"}
                  </Button>
                );
              }}
              mobileTitle={(ticket) => (
                <span className="font-medium">
                  {ticket.ticketNumber} — {ticket.title}
                </span>
              )}
            />
          </CardContent>
        </Card>
      )}

      {assigningTicket ? (
        <AssignAgentDialog
          ticket={assigningTicket}
          departmentTickets={allTickets}
          onClose={() => setAssigningTicket(null)}
          onAssigned={handleAssigned}
        />
      ) : null}
    </div>
  );
}
