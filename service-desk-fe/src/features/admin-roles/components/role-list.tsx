"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, ShieldCheck, Users } from "lucide-react";
import {
  DataTable,
  StatCard,
  type DataTableColumn,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { getAdminUsers } from "@/features/admin-users/api";
import {
  PERMISSION_GROUPS,
  buildRoleRows,
  type RoleRow,
} from "../model";

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function RoleList() {
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });

  const rows = buildRoleRows(usersQuery.data ?? []);
  const assignedUsers = new Set(
    (usersQuery.data ?? [])
      .filter((user) => user.roles.length > 0)
      .map((user) => user.id),
  ).size;

  const columns: readonly DataTableColumn<RoleRow>[] = [
    {
      id: "role",
      header: "Role",
      cell: (row) => (
        <Link
          href={`/admin/roles/${row.role}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.label}
        </Link>
      ),
    },
    {
      id: "description",
      header: "Description",
      cell: (row) => (
        <span className="block max-w-md text-sm text-muted-foreground">
          {row.description}
        </span>
      ),
    },
    {
      id: "assignedCount",
      header: "Assigned Users",
      cell: (row) => <span className="tabular-nums">{row.assignedCount}</span>,
    },
    {
      id: "createdAt",
      header: "Created",
      cell: () => <span className="text-muted-foreground">Not tracked</span>,
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Roles</h1>
          <p className="text-sm text-muted-foreground">
            Review application roles, their permission mapping and assigned
            users.
          </p>
        </div>
        <Link
          href="/admin/permissions"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          <KeyRound aria-hidden="true" />
          Permission Matrix
        </Link>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Role metadata and permissions are static reference data: the backend
        does not expose a roles endpoint yet. Assigned user counts are derived
        from the user directory.
      </p>

      <section aria-label="Role summary">
        <h2 className="sr-only">Role summary</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard title="Total Roles" value={rows.length} icon={ShieldCheck} />
          <StatCard
            title="Permission Groups"
            value={PERMISSION_GROUPS.length}
            icon={KeyRound}
          />
          <StatCard title="Assigned Users" value={assignedUsers} icon={Users} />
        </div>
      </section>

      <Card className="min-w-0">
        <CardContent className="min-w-0 pt-6">
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(row) => row.role}
            caption="roles"
            loading={usersQuery.isPending}
            error={
              usersQuery.isError
                ? getErrorMessage(usersQuery.error)
                : undefined
            }
            onRetry={() => void usersQuery.refetch()}
            mobileTitle={(row) => (
              <Link
                href={`/admin/roles/${row.role}`}
                className="underline-offset-4 hover:underline"
              >
                {row.label}
              </Link>
            )}
            rowActions={(row) => (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Link
                  href={`/admin/roles/${row.role}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  View
                </Link>
                <Link
                  href={`/admin/roles/${row.role}#assigned-users`}
                  className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                >
                  View users
                </Link>
              </div>
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}
