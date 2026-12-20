"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Building2,
  CircleCheck,
  Ticket,
  Users,
  UserPlus,
} from "lucide-react";
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  Pagination,
  SearchInput,
  StatCard,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { SortDirection } from "@/types/api";
import { getAdminUsers } from "@/features/admin-users/api";
import { getAdminTickets } from "@/features/admin-dashboard/api";
import { getDepartments } from "../api";
import {
  DEFAULT_DEPARTMENT_FILTERS,
  DEPARTMENT_STATUS_LABELS,
  buildDepartmentRows,
  filterDepartmentRows,
  hasActiveDepartmentFilters,
  sortDepartmentRows,
  summarizeDepartments,
  type DepartmentFilters,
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

export function DepartmentsList() {
  const { preferences, savePreferences } = useDepartmentPreferences();
  const [filters, setFilters] = React.useState<DepartmentFilters>(
    DEFAULT_DEPARTMENT_FILTERS,
  );
  const [sortBy, setSortBy] = React.useState("name");
  const [direction, setDirection] = React.useState<SortDirection>("ASC");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [searchResetKey, setSearchResetKey] = React.useState(0);
  const [statusTarget, setStatusTarget] = React.useState<DepartmentRow | null>(
    null,
  );

  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });

  const rows = React.useMemo(
    () =>
      buildDepartmentRows(
        departmentsQuery.data ?? [],
        usersQuery.data ?? [],
        ticketsQuery.data ?? [],
        preferences,
      ),
    [departmentsQuery.data, usersQuery.data, ticketsQuery.data, preferences],
  );
  const summary = React.useMemo(() => summarizeDepartments(rows), [rows]);
  const filteredRows = React.useMemo(
    () => filterDepartmentRows(rows, filters),
    [rows, filters],
  );
  const sortedRows = React.useMemo(
    () => sortDepartmentRows(filteredRows, sortBy, direction),
    [filteredRows, sortBy, direction],
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const isLoading =
    departmentsQuery.isPending ||
    usersQuery.isPending ||
    ticketsQuery.isPending;
  const isError =
    departmentsQuery.isError || usersQuery.isError || ticketsQuery.isError;
  const errorSource =
    departmentsQuery.error ?? usersQuery.error ?? ticketsQuery.error;

  const retry = () => {
    void departmentsQuery.refetch();
    void usersQuery.refetch();
    void ticketsQuery.refetch();
  };

  const managerOptions = React.useMemo(() => {
    const managers = new Map<number, string>();
    for (const row of rows) {
      for (const manager of row.managers) {
        managers.set(manager.id, manager.fullName);
      }
    }
    return [...managers.entries()].sort((left, right) =>
      left[1].localeCompare(right[1], undefined, { sensitivity: "base" }),
    );
  }, [rows]);

  const updateFilters = (patch: Partial<DepartmentFilters>) => {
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

  const applyStatus = (row: DepartmentRow, status: DepartmentStatus) => {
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
      return;
    }
    setStatusTarget(null);
    toast.success(
      status === "ACTIVE"
        ? "Department marked active"
        : "Department marked inactive",
    );
  };

  const columns: readonly DataTableColumn<DepartmentRow>[] = [
    {
      id: "name",
      header: "Department",
      sortable: true,
      cell: (row) => (
        <Link
          href={`/admin/departments/${row.id}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.name}
        </Link>
      ),
    },
    {
      id: "code",
      header: "Code",
      sortable: true,
      cell: (row) => <Badge variant="secondary">{row.code}</Badge>,
    },
    {
      id: "description",
      header: "Description",
      cell: (row) => (
        <span
          className="block max-w-64 truncate text-sm text-muted-foreground"
          title={row.description ?? undefined}
        >
          {row.description || "—"}
        </span>
      ),
    },
    {
      id: "managerNames",
      header: "Manager",
      sortable: true,
      cell: (row) => (
        <span className="block max-w-48 truncate">
          {row.managerNames.join(", ") || "Unassigned"}
        </span>
      ),
    },
    {
      id: "memberCount",
      header: "Members",
      sortable: true,
      cell: (row) => <span className="tabular-nums">{row.memberCount}</span>,
    },
    {
      id: "agentCount",
      header: "Agents",
      sortable: true,
      cell: (row) => <span className="tabular-nums">{row.agentCount}</span>,
    },
    {
      id: "activeTicketCount",
      header: "Active Tickets",
      sortable: true,
      cell: (row) => (
        <span className="tabular-nums">{row.activeTicketCount}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      cell: (row) => <DepartmentStatusBadge status={row.status} />,
    },
  ];

  const sort: DataTableSort = { sortBy, direction };
  const hasFilters = hasActiveDepartmentFilters(filters);

  if (isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">Departments</h1>
        <ErrorState
          title="Could not load departments"
          description={getErrorMessage(errorSource)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Departments</h1>
          <p className="text-sm text-muted-foreground">
            Manage company departments, their managers, members and ticket
            load.
          </p>
        </div>
        <Link
          href="/admin/departments/new"
          className={cn(buttonVariants({ variant: "default" }))}
        >
          <UserPlus aria-hidden="true" />
          Create Department
        </Link>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Department codes and activation state are stored in this browser only
        because the backend does not expose those fields yet. Member, agent and
        ticket counts are derived from the user and ticket directories.
      </p>

      <section aria-label="Department summary">
        <h2 className="sr-only">Department summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Departments"
            value={summary.totalDepartments}
            icon={Building2}
            loading={isLoading}
          />
          <StatCard
            title="Active Departments"
            value={summary.activeDepartments}
            icon={CircleCheck}
            loading={isLoading}
          />
          <StatCard
            title="Department Members"
            value={summary.totalMembers}
            icon={Users}
            loading={isLoading}
          />
          <StatCard
            title="Active Tickets"
            value={summary.activeTickets}
            icon={Ticket}
            loading={isLoading}
          />
        </div>
      </section>

      <div className="space-y-4">
        <SearchInput
          key={searchResetKey}
          label="Search departments"
          placeholder="Search by name, code or manager"
          onValueChange={(search) => updateFilters({ search })}
        />

        <FilterPanel defaultOpen activeFilters={[]} className="space-y-0">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="department-filter-status">Status</Label>
              <select
                id="department-filter-status"
                value={filters.status}
                onChange={(event) =>
                  updateFilters({
                    status: event.target.value as DepartmentStatus | "",
                  })
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="department-filter-manager">Manager</Label>
              <select
                id="department-filter-manager"
                value={filters.managerId}
                onChange={(event) =>
                  updateFilters({ managerId: event.target.value })
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="all">All managers</option>
                <option value="none">No manager</option>
                {managerOptions.map(([id, name]) => (
                  <option key={id} value={String(id)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasFilters ? (
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilters(DEFAULT_DEPARTMENT_FILTERS);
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
            caption="departments"
            loading={isLoading}
            sort={sort}
            onSortChange={handleSort}
            mobileTitle={(row) => (
              <Link
                href={`/admin/departments/${row.id}`}
                className="underline-offset-4 hover:underline"
              >
                {row.name}
              </Link>
            )}
            rowActions={(row) => (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Link
                  href={`/admin/departments/${row.id}`}
                  aria-label={`View ${row.name}`}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                  )}
                >
                  View
                </Link>
                <Link
                  href={`/admin/departments/${row.id}/edit`}
                  aria-label={`Edit ${row.name}`}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                  )}
                >
                  Edit
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${
                    row.status === "ACTIVE" ? "Deactivate" : "Activate"
                  } ${row.name}`}
                  onClick={() => setStatusTarget(row)}
                >
                  {row.status === "ACTIVE" ? "Deactivate" : "Activate"}
                </Button>
              </div>
            )}
            empty={
              rows.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No departments yet"
                  description="Create the first department to organise users and tickets."
                  action={
                    <Link
                      href="/admin/departments/new"
                      className={cn(
                        buttonVariants({ variant: "default", size: "sm" }),
                      )}
                    >
                      Create Department
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  icon={Building2}
                  title="No departments match your filters"
                  description="Adjust or reset the filters to see more departments."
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

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.status === "INACTIVE"
            ? "Activate department?"
            : "Deactivate department?"
        }
        description={
          statusTarget
            ? statusTarget.status === "INACTIVE"
              ? `Mark ${statusTarget.name} as active again. This browser-local status is not enforced by the backend.`
              : `${statusTarget.name} has ${statusTarget.activeTicketCount} active ticket${
                  statusTarget.activeTicketCount === 1 ? "" : "s"
                } that still reference it. Existing tickets remain visible and keep their SLA; route new work elsewhere. The backend does not support department status yet, so this change is stored in this browser only.`
            : undefined
        }
        confirmLabel={
          statusTarget?.status === "INACTIVE" ? "Activate" : "Deactivate"
        }
        destructive={statusTarget?.status !== "INACTIVE"}
        onConfirm={() => {
          if (!statusTarget) return;
          applyStatus(
            statusTarget,
            statusTarget.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
          );
        }}
      />
    </div>
  );
}
