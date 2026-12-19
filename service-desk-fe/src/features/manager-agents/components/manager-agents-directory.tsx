"use client";

import * as React from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  UserAvatar,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { SortDirection, UserStatus } from "@/types/api";
import { useNow } from "@/features/manager-dashboard/use-now";
import {
  buildAgentDirectoryRows,
  sortAgentDirectoryRows,
  type AgentDirectoryRow,
} from "../model";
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

function agentHref(agentId: number): string {
  return `/manager/agents?agent=${agentId}`;
}

export function ManagerAgentsDirectory() {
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
  const [sortBy, setSortBy] = React.useState<string>("agentName");
  const [direction, setDirection] = React.useState<SortDirection>("ASC");

  const rows = React.useMemo(
    () => buildAgentDirectoryRows(agents, tickets, now),
    [agents, tickets, now],
  );
  const sortedRows = React.useMemo(
    () => sortAgentDirectoryRows(rows, sortBy, direction),
    [rows, sortBy, direction],
  );

  const sort: DataTableSort = { sortBy, direction };
  const handleSort = (columnId: string) => {
    if (columnId === sortBy) {
      setDirection((current) => (current === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(columnId);
      setDirection("ASC");
    }
  };

  const columns: readonly DataTableColumn<AgentDirectoryRow>[] = [
    {
      id: "agentName",
      header: "Agent Name",
      sortable: true,
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar name={row.agentName} size="sm" decorative />
          <Link
            href={agentHref(row.agentId)}
            className="truncate font-medium underline-offset-4 hover:underline"
          >
            {row.agentName}
          </Link>
        </div>
      ),
    },
    {
      id: "email",
      header: "Email",
      sortable: true,
      cell: (row) => (
        <span className="block truncate">{row.email}</span>
      ),
    },
    {
      id: "employeeCode",
      header: "Employee Code",
      // Backend UserDetailResponse has no employeeCode field yet.
      cell: () => "—",
    },
    {
      id: "status",
      header: "Account Status",
      sortable: true,
      cell: (row) => USER_STATUS_LABELS[row.status] ?? row.status,
    },
    {
      id: "assignedTickets",
      header: "Assigned Tickets",
      sortable: true,
      cellClassName: "tabular-nums",
      cell: (row) => row.assignedTickets,
    },
    {
      id: "inProgressTickets",
      header: "In Progress Tickets",
      sortable: true,
      cellClassName: "tabular-nums",
      cell: (row) => row.inProgressTickets,
    },
    {
      id: "resolvedTickets",
      header: "Resolved Tickets",
      sortable: true,
      cellClassName: "tabular-nums",
      cell: (row) => row.resolvedTickets,
    },
    {
      id: "overdueTickets",
      header: "Overdue Tickets",
      sortable: true,
      cellClassName: "tabular-nums",
      cell: (row) => row.overdueTickets,
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Agent List</h1>
        <p className="text-sm text-muted-foreground">
          Monitor agents in your department and their current ticket workload.
        </p>
      </header>

      {isError ? (
        <ErrorState
          title="Could not load department agents"
          description={errorMessage(error)}
          onRetry={refetch}
        />
      ) : isPending ? (
        <LoadingState label="Loading department agents" rows={6} />
      ) : departmentId === null ? (
        <EmptyState
          icon={Users}
          title="No department assigned"
          description="Managers need a department assignment to view agents."
        />
      ) : agents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No agents in this department"
          description="Agent accounts assigned to your department will appear here."
        />
      ) : (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Department Agents</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <DataTable
              columns={columns}
              data={sortedRows}
              getRowId={(row) => String(row.agentId)}
              caption="department agents"
              sort={sort}
              onSortChange={handleSort}
              mobileTitle={(row) => (
                <span className="flex items-center gap-2">
                  <UserAvatar name={row.agentName} size="sm" decorative />
                  <Link
                    href={agentHref(row.agentId)}
                    className="underline-offset-4 hover:underline"
                  >
                    {row.agentName}
                  </Link>
                </span>
              )}
              rowActions={(row) => (
                <Link
                  href={agentHref(row.agentId)}
                  aria-label={`View agent ${row.agentName}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  View
                </Link>
              )}
              empty={
                <EmptyState
                  icon={Users}
                  title="No agents in this department"
                  description="Agent accounts assigned to your department will appear here."
                />
              }
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
