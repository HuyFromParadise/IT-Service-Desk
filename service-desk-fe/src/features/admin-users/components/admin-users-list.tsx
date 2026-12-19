"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleCheck, Lock, UserPlus, Users, UserX } from "lucide-react";
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  Pagination,
  SearchInput,
  StatCard,
  UserAvatar,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toApiError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  ApiRole,
  SortDirection,
  UserDetailResponse,
  UserStatus,
} from "@/types/api";
import {
  getAllAuditLogs,
  getAdminUsers,
  getDepartments,
  updateAdminUserStatus,
} from "../api";
import { invalidateUserCaches } from "../cache";
import {
  DEFAULT_USER_FILTERS,
  USER_ROLE_LABELS,
  USER_ROLE_OPTIONS,
  USER_STATUS_LABELS,
  deriveUserRows,
  filterUserRows,
  hasActiveUserFilters,
  sortUserRows,
  summarizeUsers,
  validateAdminRemoval,
  type UserDirectoryRow,
  type UserFilters,
} from "../model";

function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

const STATUS_CLASSES: Record<UserStatus, string> = {
  ACTIVE:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  INACTIVE: "border-border bg-muted text-foreground",
  LOCKED:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
};

function UserStatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", STATUS_CLASSES[status])}
    >
      {USER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

interface StatusTarget {
  user: UserDirectoryRow;
  nextStatus: UserStatus;
}

export function AdminUsersList() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = React.useState<UserFilters>(
    DEFAULT_USER_FILTERS,
  );
  const [sortBy, setSortBy] = React.useState<string>("fullName");
  const [direction, setDirection] = React.useState<SortDirection>("ASC");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [searchResetKey, setSearchResetKey] = React.useState(0);
  const [statusTarget, setStatusTarget] = React.useState<StatusTarget | null>(
    null,
  );

  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const logsQuery = useQuery({
    queryKey: ["audit-logs", "all"],
    queryFn: ({ signal }) => getAllAuditLogs({ signal }),
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: number;
      status: UserStatus;
    }) => updateAdminUserStatus(id, status),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData<UserDetailResponse[]>(
        ["admin-users", "all"],
        (current) =>
          current?.map((user) =>
            user.id === updated.id ? updated : user,
          ),
      );
      queryClient.setQueryData(["admin-user", updated.id], updated);
      invalidateUserCaches(queryClient);
      setStatusTarget(null);
      toast.success(
        variables.status === "ACTIVE"
          ? "User activated"
          : "User deactivated",
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error) ?? "Could not update user status");
    },
  });

  const rows = React.useMemo(
    () => deriveUserRows(usersQuery.data ?? [], logsQuery.data ?? []),
    [usersQuery.data, logsQuery.data],
  );
  const summary = React.useMemo(() => summarizeUsers(rows), [rows]);
  const filteredRows = React.useMemo(
    () => filterUserRows(rows, filters),
    [rows, filters],
  );
  const sortedRows = React.useMemo(
    () => sortUserRows(filteredRows, sortBy, direction),
    [filteredRows, sortBy, direction],
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const isLoading =
    usersQuery.isPending ||
    logsQuery.isPending ||
    departmentsQuery.isPending;
  const isError = usersQuery.isError || logsQuery.isError;
  const errorSource = usersQuery.error ?? logsQuery.error;

  const retry = () => {
    void usersQuery.refetch();
    void logsQuery.refetch();
    void departmentsQuery.refetch();
  };

  const updateFilters = (patch: Partial<UserFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setPage(1);
  };

  const handleSort = (columnId: string) => {
    if (columnId === sortBy) {
      setDirection((current) => (current === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(columnId);
      setDirection("ASC");
    }
    setPage(1);
  };

  const requestStatusChange = (row: UserDirectoryRow, nextStatus: UserStatus) => {
    if (statusMutation.isPending) return;
    const guard = validateAdminRemoval(rows, row.id, { status: nextStatus });
    if (guard) {
      toast.error(guard);
      return;
    }
    setStatusTarget({ user: row, nextStatus });
  };

  const columns: readonly DataTableColumn<UserDirectoryRow>[] = [
    {
      id: "fullName",
      header: "User",
      sortable: true,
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
      sortable: true,
      cell: (row) => <span className="block truncate">{row.email}</span>,
    },
    {
      id: "roles",
      header: "Roles",
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.roles.map((role) => (
            <Badge key={role} variant="secondary">
              {USER_ROLE_LABELS[role as ApiRole] ?? role}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      id: "departmentName",
      header: "Department",
      sortable: true,
      cell: (row) => row.departmentName ?? "—",
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      cell: (row) => <UserStatusBadge status={row.status} />,
    },
    {
      id: "lastLoginAt",
      header: "Last Login",
      sortable: true,
      cell: (row) =>
        row.lastLoginAt ? formatDateTime(row.lastLoginAt) : "—",
    },
  ];

  const sort: DataTableSort = { sortBy, direction };
  const hasFilters = hasActiveUserFilters(filters);
  const loading = isLoading;

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">All Users</h1>
          <p className="text-sm text-muted-foreground">
            Manage user accounts, roles, departments and account status.
          </p>
        </div>
        <Link
          href="/admin/users/new"
          className={cn(buttonVariants({ variant: "default" }))}
        >
          <UserPlus aria-hidden="true" />
          Create User
        </Link>
      </header>

      {isError ? (
        <ErrorState
          title="Could not load users"
          description={getErrorMessage(errorSource)}
          onRetry={retry}
        />
      ) : loading ? (
        <LoadingState label="Loading users" rows={6} />
      ) : (
        <>
          <section aria-label="User summary">
            <h2 className="sr-only">User summary</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Users"
                value={summary.totalUsers}
                icon={Users}
              />
              <StatCard
                title="Active Users"
                value={summary.activeUsers}
                icon={CircleCheck}
              />
              <StatCard
                title="Inactive Users"
                value={summary.inactiveUsers}
                icon={UserX}
              />
              <StatCard
                title="Locked Accounts"
                value={summary.lockedUsers}
                icon={Lock}
              />
            </div>
          </section>

          <div className="space-y-4">
            <SearchInput
              key={searchResetKey}
              label="Search users"
              placeholder="Search by name or email"
              onValueChange={(search) => updateFilters({ search })}
            />

            {departmentsQuery.isError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <span>
                  Could not load departments.{" "}
                  {getErrorMessage(departmentsQuery.error)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void departmentsQuery.refetch()}
                >
                  Retry departments
                </Button>
              </div>
            ) : null}

            <FilterPanel
              defaultOpen
              activeFilters={[]}
              className="space-y-0"
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="user-filter-role">Role</Label>
                  <select
                    id="user-filter-role"
                    value={filters.role}
                    onChange={(event) =>
                      updateFilters({
                        role: event.target.value as ApiRole | "",
                      })
                    }
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">All roles</option>
                    {USER_ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-filter-department">Department</Label>
                  <select
                    id="user-filter-department"
                    value={filters.departmentId}
                    onChange={(event) =>
                      updateFilters({ departmentId: event.target.value })
                    }
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="all">All departments</option>
                    <option value="none">No department</option>
                    {(departmentsQuery.data ?? []).map((department) => (
                      <option key={department.id} value={String(department.id)}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-filter-status">Status</Label>
                  <select
                    id="user-filter-status"
                    value={filters.status}
                    onChange={(event) =>
                      updateFilters({
                        status: event.target.value as UserStatus | "",
                      })
                    }
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">All statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="LOCKED">Locked</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-filter-created-from">Created from</Label>
                  <Input
                    id="user-filter-created-from"
                    type="date"
                    value={filters.createdFrom}
                    onChange={(event) =>
                      updateFilters({ createdFrom: event.target.value })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-filter-created-to">Created to</Label>
                  <Input
                    id="user-filter-created-to"
                    type="date"
                    value={filters.createdTo}
                    onChange={(event) =>
                      updateFilters({ createdTo: event.target.value })
                    }
                  />
                </div>
              </div>

              {hasFilters ? (
                <div className="pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFilters(DEFAULT_USER_FILTERS);
                      setSearchResetKey((key) => key + 1);
                      setPage(1);
                    }}
                  >
                    Reset filters
                  </Button>
                </div>
              ) : null}
            </FilterPanel>
          </div>

          <Card className="min-w-0">
            <CardContent className="min-w-0 space-y-3 pt-6">
              <DataTable
                columns={columns}
                data={pagedRows}
                getRowId={(row) => String(row.id)}
                caption="users"
                sort={sort}
                onSortChange={handleSort}
                mobileTitle={(row) => (
                  <Link
                    href={`/admin/users/${row.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {row.fullName}
                  </Link>
                )}
                rowActions={(row) => (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Link
                      href={`/admin/users/${row.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                      )}
                    >
                      View
                    </Link>
                    {row.status === "ACTIVE" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={statusMutation.isPending}
                        aria-label={`Deactivate ${row.fullName}`}
                        onClick={() =>
                          requestStatusChange(row, "INACTIVE")
                        }
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={statusMutation.isPending}
                        aria-label={`Activate ${row.fullName}`}
                        onClick={() => requestStatusChange(row, "ACTIVE")}
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                )}
                empty={
                  rows.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="No users yet"
                      description="Create the first user account to get started."
                      action={
                        <Link
                          href="/admin/users/new"
                          className={cn(
                            buttonVariants({ variant: "default", size: "sm" }),
                          )}
                        >
                          Create User
                        </Link>
                      }
                    />
                  ) : (
                    <EmptyState
                      icon={Users}
                      title="No users match your filters"
                      description="Adjust or reset the filters to see more users."
                    />
                  )
                }
              />

              {sortedRows.length > 0 ? (
                <Pagination
                  page={safePage}
                  pageSize={pageSize}
                  total={sortedRows.length}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                />
              ) : null}
            </CardContent>
          </Card>
        </>
      )}

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open && !statusMutation.isPending) setStatusTarget(null);
        }}
        title={
          statusTarget?.nextStatus === "ACTIVE"
            ? "Activate user?"
            : "Deactivate user?"
        }
        description={
          statusTarget
            ? statusTarget.nextStatus === "ACTIVE"
              ? `Reactivate ${statusTarget.user.fullName}'s account and restore access.`
              : `Deactivate ${statusTarget.user.fullName}'s account and revoke active sessions. They will no longer be able to sign in.`
            : undefined
        }
        confirmLabel={
          statusTarget?.nextStatus === "ACTIVE" ? "Activate" : "Deactivate"
        }
        destructive={statusTarget?.nextStatus !== "ACTIVE"}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (!statusTarget) return;
          statusMutation.mutate({
            id: statusTarget.user.id,
            status: statusTarget.nextStatus,
          });
        }}
      />
    </div>
  );
}
