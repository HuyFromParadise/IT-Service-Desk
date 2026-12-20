"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  CircleCheck,
  Pencil,
  Ticket,
  Users,
  UserX,
} from "lucide-react";
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  StatCard,
  StatusBadge,
  UserAvatar,
  type DataTableColumn,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketResponse, UserDetailResponse } from "@/types/api";
import { getAdminUsers } from "@/features/admin-users/api";
import {
  USER_ROLE_LABELS,
  sortUserRoles,
} from "@/features/admin-users/model";
import { getAdminTickets } from "@/features/admin-dashboard/api";
import { getDepartment } from "../api";
import {
  DEPARTMENT_STATUS_LABELS,
  buildDepartmentRows,
  filterDepartmentMembers,
  filterDepartmentTickets,
  type DepartmentRow,
  type DepartmentStatus,
} from "../model";
import { useDepartmentPreferences } from "../use-department-preferences";

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

const STATUS_CLASSES: Record<DepartmentStatus, string> = {
  ACTIVE:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  INACTIVE: "border-border bg-muted text-foreground",
};

function DepartmentStatusBadge({ status }: { status: DepartmentStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", STATUS_CLASSES[status])}
    >
      {DEPARTMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

const memberColumns: readonly DataTableColumn<UserDetailResponse>[] = [
  {
    id: "fullName",
    header: "User",
    cell: (row) => (
      <div className="flex min-w-0 items-center gap-2">
        <UserAvatar name={row.fullName} size="sm" decorative />
        <Link
          href={`/admin/users/${row.id}`}
          className="truncate font-medium underline-offset-4 hover:underline"
        >
          {row.fullName}
        </Link>
      </div>
    ),
  },
  {
    id: "email",
    header: "Email",
    cell: (row) => <span className="block truncate">{row.email}</span>,
  },
  {
    id: "roles",
    header: "Roles",
    cell: (row) => (
      <div className="flex flex-wrap gap-1">
        {sortUserRoles(row.roles).map((role) => (
          <Badge key={role} variant="secondary">
            {USER_ROLE_LABELS[role] ?? role}
          </Badge>
        ))}
      </div>
    ),
  },
];

const ticketColumns: readonly DataTableColumn<TicketResponse>[] = [
  {
    id: "ticketNumber",
    header: "Ticket",
    cell: (row) => (
      <Link
        href={`/admin/tickets?ticket=${row.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {row.ticketNumber}
      </Link>
    ),
  },
  {
    id: "title",
    header: "Title",
    cell: (row) => (
      <span className="block max-w-64 truncate" title={row.title}>
        {row.title}
      </span>
    ),
  },
  {
    id: "status",
    header: "Status",
    cell: (row) => <StatusBadge status={row.status} />,
  },
  {
    id: "createdAt",
    header: "Created",
    cell: (row) => formatDate(row.createdAt),
  },
];

interface DepartmentDetailContentProps {
  row: DepartmentRow;
  members: UserDetailResponse[];
  tickets: TicketResponse[];
  status: DepartmentStatus;
  activeTicketCount: number;
  membersLoading: boolean;
  membersError: string | null;
  onRetryMembers: () => void;
  ticketsLoading: boolean;
  ticketsError: string | null;
  onRetryTickets: () => void;
  onStatusChange: (status: DepartmentStatus) => boolean;
}

function DepartmentDetailContent({
  row,
  members,
  tickets,
  status,
  activeTicketCount,
  membersLoading,
  membersError,
  onRetryMembers,
  ticketsLoading,
  ticketsError,
  onRetryTickets,
  onStatusChange,
}: DepartmentDetailContentProps) {
  const [statusTarget, setStatusTarget] = React.useState<DepartmentStatus | null>(
    null,
  );

  const nextStatus: DepartmentStatus =
    status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  const recentTickets = tickets.slice(0, 10);
  const managerNames = row.managerNames.join(", ") || "Unassigned";
  const usersUnavailable = membersLoading || membersError !== null;
  const ticketsUnavailable = ticketsLoading || ticketsError !== null;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/admin/departments"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to departments
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {row.name}
            </h1>
            <Badge variant="secondary">{row.code}</Badge>
            <DepartmentStatusBadge status={status} />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {row.description || "No description provided."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/departments/${row.id}/edit`}
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Pencil aria-hidden="true" />
            Edit Department
          </Link>
          <Button
            type="button"
            variant={status === "ACTIVE" ? "outline" : "default"}
            onClick={() => setStatusTarget(nextStatus)}
          >
            {status === "ACTIVE" ? (
              <UserX aria-hidden="true" />
            ) : (
              <CircleCheck aria-hidden="true" />
            )}
            {status === "ACTIVE" ? "Deactivate Department" : "Activate Department"}
          </Button>
        </div>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Department codes and activation state are stored in this browser only
        because the backend does not persist those fields yet. Counts are derived
        from the user and ticket directories.
      </p>

      <section aria-label="Department statistics">
        <h2 className="sr-only">Department statistics</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Members"
            value={usersUnavailable ? "—" : row.memberCount}
            icon={Users}
            loading={membersLoading}
          />
          <StatCard
            title="Agents"
            value={usersUnavailable ? "—" : row.agentCount}
            icon={Building2}
            loading={membersLoading}
          />
          <StatCard
            title="Active Tickets"
            value={ticketsUnavailable ? "—" : row.activeTicketCount}
            icon={Ticket}
            loading={ticketsLoading}
          />
          <StatCard
            title="Resolved Tickets"
            value={ticketsUnavailable ? "—" : row.resolvedTicketCount}
            icon={CircleCheck}
            loading={ticketsLoading}
          />
        </div>
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-1">
          <CardHeader>
            <CardTitle>Department Information</CardTitle>
          </CardHeader>
          <CardContent>
            <section aria-label="Department information">
              <dl className="space-y-3">
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">Manager</dt>
                  <dd className="text-sm font-medium">{managerNames}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">Created</dt>
                  <dd className="text-sm font-medium">
                    {row.createdAt ? formatDate(row.createdAt) : "—"}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">Updated</dt>
                  <dd className="text-sm font-medium">
                    {row.updatedAt ? formatDate(row.updatedAt) : "—"}
                  </dd>
                </div>
              </dl>
            </section>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Department Members</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <DataTable
              columns={memberColumns}
              data={members}
              getRowId={(member) => String(member.id)}
              caption="department members"
              loading={membersLoading}
              error={membersError ?? undefined}
              onRetry={onRetryMembers}
              empty={
                <EmptyState
                  icon={Users}
                  title="No members yet"
                  description="Assign users to this department from their user detail page."
                />
              }
              mobileTitle={(member) => (
                <Link
                  href={`/admin/users/${member.id}`}
                  className="underline-offset-4 hover:underline"
                >
                  {member.fullName}
                </Link>
              )}
            />
          </CardContent>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Recent Tickets</CardTitle>
          <Link
            href={`/admin/tickets?departmentId=${row.id}`}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            View all department tickets
          </Link>
        </CardHeader>
        <CardContent className="min-w-0">
          <DataTable
            columns={ticketColumns}
            data={recentTickets}
            getRowId={(ticket) => String(ticket.id)}
            caption="recent department tickets"
            loading={ticketsLoading}
            error={ticketsError ?? undefined}
            onRetry={onRetryTickets}
            empty={
              <EmptyState
                icon={Ticket}
                title="No tickets yet"
                description="Tickets raised against this department will appear here."
              />
            }
            mobileTitle={(ticket) => (
              <Link
                href={`/admin/tickets?ticket=${ticket.id}`}
                className="underline-offset-4 hover:underline"
              >
                {ticket.ticketNumber}
              </Link>
            )}
          />
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget === "ACTIVE"
            ? "Activate department?"
            : "Deactivate department?"
        }
        description={
          statusTarget === "INACTIVE"
            ? `${row.name} has ${activeTicketCount} active ticket${
                activeTicketCount === 1 ? "" : "s"
              } that still reference it. Existing tickets remain visible and keep their SLA; route new work elsewhere. The backend does not support department status yet, so this change is stored in this browser only.`
            : `Mark ${row.name} as active again. This browser-local status is not enforced by the backend.`
        }
        confirmLabel={
          statusTarget === "INACTIVE" ? "Deactivate" : "Activate"
        }
        destructive={statusTarget === "INACTIVE"}
        onConfirm={() => {
          if (statusTarget === null) return;
          if (onStatusChange(statusTarget)) setStatusTarget(null);
        }}
      />
    </div>
  );
}

export function DepartmentDetail({ departmentId }: { departmentId: number }) {
  const { preferences, savePreferences, ready } = useDepartmentPreferences();

  const departmentQuery = useQuery({
    queryKey: ["department", departmentId],
    queryFn: ({ signal }) => getDepartment(departmentId, { signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });

  if (departmentQuery.isError) {
    return (
      <div className="min-w-0 space-y-6">
        <Link
          href="/admin/departments"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to departments
        </Link>
        <ErrorState
          title="Could not load department"
          description={getErrorMessage(departmentQuery.error)}
          onRetry={() => void departmentQuery.refetch()}
        />
      </div>
    );
  }

  if (departmentQuery.isPending || !departmentQuery.data || !ready) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">Department details</h1>
        <LoadingState label="Loading department" rows={6} />
      </div>
    );
  }

  const department = departmentQuery.data;
  const users = usersQuery.data ?? [];
  const tickets = ticketsQuery.data ?? [];
  const row = buildDepartmentRows(
    [department],
    users,
    tickets,
    preferences,
  )[0];

  const applyStatus = (status: DepartmentStatus): boolean => {
    const next = {
      ...preferences,
      statuses: {
        ...preferences.statuses,
        [String(row.id)]: status,
      },
    };
    if (!savePreferences(next)) {
      toast.error(
        "Could not save the department status in this browser. Check storage permissions and try again.",
      );
      return false;
    }
    toast.success(
      status === "ACTIVE"
        ? "Department marked active"
        : "Department marked inactive",
    );
    return true;
  };

  return (
    <DepartmentDetailContent
      row={row}
      members={filterDepartmentMembers(users, department.id)}
      tickets={filterDepartmentTickets(tickets, department.id)}
      status={row.status}
      activeTicketCount={row.activeTicketCount}
      membersLoading={usersQuery.isPending}
      membersError={
        usersQuery.isError
          ? (getErrorMessage(usersQuery.error) ?? null)
          : null
      }
      onRetryMembers={() => void usersQuery.refetch()}
      ticketsLoading={ticketsQuery.isPending}
      ticketsError={
        ticketsQuery.isError
          ? (getErrorMessage(ticketsQuery.error) ?? null)
          : null
      }
      onRetryTickets={() => void ticketsQuery.refetch()}
      onStatusChange={applyStatus}
    />
  );
}
