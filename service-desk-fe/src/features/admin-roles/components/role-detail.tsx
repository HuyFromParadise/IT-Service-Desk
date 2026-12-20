"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, KeyRound, Users } from "lucide-react";
import {
  DataTable,
  EmptyState,
  StatCard,
  UserAvatar,
  type DataTableColumn,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { ApiRole, UserDetailResponse } from "@/types/api";
import { getAdminUsers } from "@/features/admin-users/api";
import {
  USER_ROLE_LABELS,
  USER_STATUS_LABELS,
} from "@/features/admin-users/model";
import {
  PERMISSION_GROUPS,
  ROLE_DESCRIPTIONS,
  ROLE_PERMISSIONS,
  getRoleAssignedUsers,
  roleHasPermission,
} from "../model";

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

const STATUS_CLASSES: Record<string, string> = {
  ACTIVE:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  INACTIVE: "border-border bg-muted text-foreground",
  LOCKED:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
};

export function RoleDetail({ role }: { role: ApiRole }) {
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });

  const label = USER_ROLE_LABELS[role] ?? role;
  const assignedUsers = getRoleAssignedUsers(usersQuery.data ?? [], role);

  const columns: readonly DataTableColumn<UserDetailResponse>[] = [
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
      id: "departmentName",
      header: "Department",
      cell: (row) => row.departmentName ?? "—",
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <Badge
          variant="outline"
          className={cn("font-medium", STATUS_CLASSES[row.status])}
        >
          {USER_STATUS_LABELS[row.status] ?? row.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/admin/roles"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to roles
        </Link>
      </div>

      <header className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
          <Badge variant="secondary">{role}</Badge>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {ROLE_DESCRIPTIONS[role]}
        </p>
        <p
          role="note"
          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
        >
          Static reference data. The permission mapping is read-only until the
          backend supports role and permission writes; server-side
          authorization remains the authority.
        </p>
      </header>

      <section aria-label="Role summary">
        <h2 className="sr-only">Role summary</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard title="Assigned Users" value={assignedUsers.length} icon={Users} />
          <StatCard
            title="Granted Permissions"
            value={ROLE_PERMISSIONS[role].length}
            icon={KeyRound}
          />
          <StatCard
            title="Permission Groups"
            value={PERMISSION_GROUPS.length}
            icon={KeyRound}
          />
        </div>
      </section>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Permission Groups</CardTitle>
        </CardHeader>
        <CardContent>
          <fieldset className="space-y-2">
            <legend className="sr-only">Permission Groups</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_GROUPS.map((group) => (
                <label
                  key={group.id}
                  className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={roleHasPermission(role, group.id)}
                    disabled
                    readOnly
                  />
                  {group.label}
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card id="assigned-users" className="min-w-0 scroll-mt-20">
        <CardHeader>
          <CardTitle>Assigned Users</CardTitle>
        </CardHeader>
        <CardContent className="min-w-0">
          <DataTable
            columns={columns}
            data={assignedUsers}
            getRowId={(row) => String(row.id)}
            caption="assigned users"
            loading={usersQuery.isPending}
            error={
              usersQuery.isError
                ? getErrorMessage(usersQuery.error)
                : undefined
            }
            onRetry={() => void usersQuery.refetch()}
            empty={
              <EmptyState
                icon={Users}
                title="No users assigned"
                description="Assign this role from a user's detail page."
              />
            }
            mobileTitle={(row) => (
              <Link
                href={`/admin/users/${row.id}`}
                className="underline-offset-4 hover:underline"
              >
                {row.fullName}
              </Link>
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}
