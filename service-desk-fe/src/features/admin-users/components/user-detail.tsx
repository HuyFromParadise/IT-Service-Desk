"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  CircleCheck,
  Lock,
  Save,
  UserX,
} from "lucide-react";
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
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
import { Label } from "@/components/ui/label";
import { toApiError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  ApiRole,
  DepartmentResponse,
  UserDetailResponse,
  UserStatus,
} from "@/types/api";
import {
  getAllAuditLogs,
  getAdminUser,
  getAdminUsers,
  getDepartments,
  getRecentUserLogs,
  updateAdminUser,
  updateAdminUserRoles,
  updateAdminUserStatus,
} from "../api";
import { invalidateUserCaches } from "../cache";
import {
  USER_ROLE_LABELS,
  USER_ROLE_OPTIONS,
  USER_STATUS_LABELS,
  buildUserActivityRows,
  deriveUserRows,
  sortUserRoles,
  validateAdminRemoval,
  type UserActivityRow,
} from "../model";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return toApiError(error).message;
}

const STATUS_CLASSES: Record<UserStatus, string> = {
  ACTIVE:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  INACTIVE: "border-border bg-muted text-foreground",
  LOCKED:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
};

interface UserDetailContentProps {
  userId: number;
  user: UserDetailResponse;
  allUsers: UserDetailResponse[];
  departments: DepartmentResponse[];
  activityRows: UserActivityRow[];
  createdAt: string | null;
  lastLoginAt: string | null;
  departmentsLoading: boolean;
  departmentsError: string | null;
  onRetryDepartments: () => void;
  activityLoading: boolean;
  activityError: string | null;
  onRetryActivity: () => void;
}

function UserDetailContent({
  userId,
  user,
  allUsers,
  departments,
  activityRows,
  createdAt,
  lastLoginAt,
  departmentsLoading,
  departmentsError,
  onRetryDepartments,
  activityLoading,
  activityError,
  onRetryActivity,
}: UserDetailContentProps) {
  const queryClient = useQueryClient();
  const [selectedRoles, setSelectedRoles] = React.useState<ApiRole[]>(() =>
    sortUserRoles(user.roles),
  );
  const [selectedDepartment, setSelectedDepartment] = React.useState(
    user.departmentId === null ? "" : String(user.departmentId),
  );
  const [statusTarget, setStatusTarget] = React.useState<UserStatus | null>(
    null,
  );

  const invalidate = React.useCallback(() => {
    invalidateUserCaches(queryClient);
  }, [queryClient]);

  const rolesMutation = useMutation({
    mutationFn: (roles: ApiRole[]) => updateAdminUserRoles(userId, roles),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-user", userId], updated);
      setSelectedRoles(sortUserRoles(updated.roles));
      invalidate();
      toast.success("Roles updated");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const departmentMutation = useMutation({
    mutationFn: (departmentId: number | null) =>
      updateAdminUser(userId, {
        fullName: user.fullName,
        email: user.email,
        departmentId,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-user", userId], updated);
      setSelectedDepartment(
        updated.departmentId === null ? "" : String(updated.departmentId),
      );
      invalidate();
      toast.success("Department updated");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: UserStatus) => updateAdminUserStatus(userId, status),
    onSuccess: (updated, status) => {
      queryClient.setQueryData(["admin-user", userId], updated);
      invalidate();
      setStatusTarget(null);
      toast.success(status === "ACTIVE" ? "User activated" : "User deactivated");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const roleLabel = (role: ApiRole) => USER_ROLE_LABELS[role] ?? role;

  const displayedRoles = sortUserRoles(user.roles);
  const rolesDirty =
    sortUserRoles(selectedRoles).join(",") !== displayedRoles.join(",");
  const departmentDirty =
    selectedDepartment !==
    (user.departmentId === null ? "" : String(user.departmentId));

  const toggleRole = (role: ApiRole, checked: boolean) => {
    setSelectedRoles((previous) =>
      checked
        ? [...new Set([...previous, role])]
        : previous.filter((item) => item !== role),
    );
  };

  const saveRoles = () => {
    const guard = validateAdminRemoval(allUsers, userId, {
      roles: selectedRoles,
    });
    if (guard) {
      toast.error(guard);
      return;
    }
    if (selectedRoles.length === 0) {
      toast.error("Select at least one role.");
      return;
    }
    rolesMutation.mutate(selectedRoles);
  };

  const requestStatusChange = (nextStatus: UserStatus) => {
    if (nextStatus !== "ACTIVE") {
      const guard = validateAdminRemoval(allUsers, userId, {
        status: nextStatus,
      });
      if (guard) {
        toast.error(guard);
        return;
      }
    }
    setStatusTarget(nextStatus);
  };

  const saveDepartment = () => {
    departmentMutation.mutate(
      selectedDepartment === "" ? null : Number(selectedDepartment),
    );
  };

  const activityColumns: readonly DataTableColumn<UserActivityRow>[] = [
    {
      id: "actor",
      header: "Actor",
      cell: (row) => row.actor,
    },
    {
      id: "action",
      header: "Action",
      cell: (row) => row.action,
    },
    {
      id: "entity",
      header: "Entity",
      cell: (row) => row.entity,
    },
    {
      id: "description",
      header: "Details",
      cell: (row) => (
        <span className="block max-w-72 truncate" title={row.description}>
          {row.description}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: "Time",
      cell: (row) => formatDateTime(row.createdAt),
    },
  ];

  const nextStatus: UserStatus =
    user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/admin/users"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to users
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar name={user.fullName} size="lg" decorative />
          <div className="min-w-0 space-y-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {user.fullName}
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              {user.email}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge
                variant="outline"
                className={cn("font-medium", STATUS_CLASSES[user.status])}
              >
                {USER_STATUS_LABELS[user.status] ?? user.status}
              </Badge>
              {displayedRoles.map((role) => (
                <Badge key={role} variant="secondary">
                  {roleLabel(role)}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant={nextStatus === "ACTIVE" ? "default" : "outline"}
          onClick={() => requestStatusChange(nextStatus)}
        >
          {nextStatus === "ACTIVE" ? (
            <CircleCheck aria-hidden="true" />
          ) : (
            <UserX aria-hidden="true" />
          )}
          {nextStatus === "ACTIVE"
            ? "Activate Account"
            : "Deactivate Account"}
        </Button>
      </header>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Account Information</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="break-all text-sm font-medium">{user.email}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Department</dt>
                <dd className="text-sm font-medium">
                  {user.departmentName ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="text-sm font-medium">
                  {USER_STATUS_LABELS[user.status] ?? user.status}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">
                  Account Created
                </dt>
                <dd className="text-sm font-medium">
                  {createdAt ? formatDate(createdAt) : "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Last Login</dt>
                <dd className="text-sm font-medium">
                  {lastLoginAt ? formatDateTime(lastLoginAt) : "—"}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-6">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Roles</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="sr-only">Roles</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {USER_ROLE_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRoles.includes(option.value)}
                          disabled={rolesMutation.isPending}
                          onChange={(event) =>
                            toggleRole(option.value, event.target.checked)
                          }
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    disabled={rolesMutation.isPending || !rolesDirty}
                    onClick={saveRoles}
                  >
                    <Save aria-hidden="true" />
                    Save Roles
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Department Assignment</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="user-detail-department">Department</Label>
                  <select
                    id="user-detail-department"
                    value={selectedDepartment}
                    disabled={departmentMutation.isPending || departmentsLoading}
                    onChange={(event) =>
                      setSelectedDepartment(event.target.value)
                    }
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">No department</option>
                    {departments.map((department) => (
                      <option key={department.id} value={String(department.id)}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                  {departmentsLoading ? (
                    <p className="text-xs text-muted-foreground">
                      Loading departments...
                    </p>
                  ) : null}
                  {departmentsError ? (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    >
                      <span>Could not load departments. {departmentsError}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetryDepartments}
                      >
                        Retry departments
                      </Button>
                    </div>
                  ) : null}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      departmentMutation.isPending ||
                      departmentsLoading ||
                      !departmentDirty
                    }
                    onClick={saveDepartment}
                  >
                    <Save aria-hidden="true" />
                    Save Department
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="min-w-0">
          <DataTable
            columns={activityColumns}
            data={activityRows}
            getRowId={(row) => String(row.id)}
            caption="Recent activity"
            loading={activityLoading}
            error={activityError ?? undefined}
            onRetry={onRetryActivity}
            empty={
              <EmptyState
                icon={Lock}
                title="No recent activity"
                description="Activity for this user will appear here."
              />
            }
          />
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open && !statusMutation.isPending) setStatusTarget(null);
        }}
        title={
          statusTarget === "ACTIVE"
            ? "Activate user?"
            : "Deactivate user?"
        }
        description={
          statusTarget === null
            ? undefined
            : statusTarget === "ACTIVE"
              ? `Reactivate ${user.fullName}'s account and restore access.`
              : `Deactivate ${user.fullName}'s account and revoke active sessions. They will no longer be able to sign in.`
        }
        confirmLabel={statusTarget === "ACTIVE" ? "Activate" : "Deactivate"}
        destructive={statusTarget !== "ACTIVE"}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (statusTarget === null) return;
          statusMutation.mutate(statusTarget);
        }}
      />
    </div>
  );
}

export function UserDetail({ userId }: { userId: number }) {
  const userQuery = useQuery({
    queryKey: ["admin-user", userId],
    queryFn: ({ signal }) => getAdminUser(userId, { signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });
  const recentLogsQuery = useQuery({
    queryKey: ["audit-logs", "user", userId],
    queryFn: ({ signal }) => getRecentUserLogs(userId, { signal }),
  });
  const allLogsQuery = useQuery({
    queryKey: ["audit-logs", "all"],
    queryFn: ({ signal }) => getAllAuditLogs({ signal }),
  });

  const isError = userQuery.isError;
  const isLoading = userQuery.isPending;
  const errorSource = userQuery.error;

  const retry = () => {
    void userQuery.refetch();
    void usersQuery.refetch();
    void departmentsQuery.refetch();
    void recentLogsQuery.refetch();
    void allLogsQuery.refetch();
  };

  if (isError) {
    return (
      <div className="min-w-0 space-y-6">
        <Link
          href="/admin/users"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to users
        </Link>
        <ErrorState
          title="Could not load user"
          description={getErrorMessage(errorSource)}
          onRetry={retry}
        />
      </div>
    );
  }

  if (isLoading || !userQuery.data) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">User details</h1>
        <LoadingState label="Loading user" rows={6} />
      </div>
    );
  }

  const user = userQuery.data;
  const cachedUsers = usersQuery.data ?? [];
  const allUsers = cachedUsers.some((entry) => entry.id === user.id)
    ? cachedUsers.map((entry) => (entry.id === user.id ? user : entry))
    : [...cachedUsers, user];
  const logs = allLogsQuery.data ?? recentLogsQuery.data ?? [];
  const directoryRow = deriveUserRows([user], logs)[0];
  const activityRows = buildUserActivityRows(
    recentLogsQuery.data ?? [],
    allUsers,
  );

  return (
    <UserDetailContent
      key={user.id}
      userId={userId}
      user={user}
      allUsers={allUsers}
      departments={departmentsQuery.data ?? []}
      activityRows={activityRows}
      createdAt={directoryRow?.createdAt ?? null}
      lastLoginAt={directoryRow?.lastLoginAt ?? null}
      departmentsLoading={departmentsQuery.isPending}
      departmentsError={
        departmentsQuery.isError
          ? getErrorMessage(departmentsQuery.error)
          : null
      }
      onRetryDepartments={() => void departmentsQuery.refetch()}
      activityLoading={recentLogsQuery.isPending}
      activityError={
        recentLogsQuery.isError
          ? getErrorMessage(recentLogsQuery.error)
          : null
      }
      onRetryActivity={() => void recentLogsQuery.refetch()}
    />
  );
}
