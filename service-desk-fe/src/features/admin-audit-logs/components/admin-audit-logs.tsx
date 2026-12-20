"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Eye, ClipboardList } from "lucide-react";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  FilterPanel,
  Pagination,
  type ActiveFilter,
  type DataTableColumn,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { getAdminUsers } from "@/features/admin-users/api";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAuditLogs } from "../api";
import { AUDIT_LOGS_QUERY_KEY } from "../cache";
import {
  AUDIT_FILTER_KEYS,
  buildAuditDiff,
  buildAuditFilterOptions,
  buildAuditLogRows,
  filterAuditLogRows,
  hasActiveAuditFilters,
  humanizeAuditAction,
  relatedEntityHref,
  sortAuditLogRows,
  type AuditDiffChange,
  type AuditFilters,
  type AuditLogRow,
} from "../model";

const USERS_QUERY_KEY = ["users", "admin", "all"] as const;

const TABLE_DEFAULTS = {
  size: 10,
  sortBy: "createdAt",
  direction: "DESC" as const,
  filterKeys: AUDIT_FILTER_KEYS,
};

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const CHANGE_META: Record<
  AuditDiffChange,
  { label: string; className: string }
> = {
  added: {
    label: "Added",
    className:
      "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  },
  removed: {
    label: "Removed",
    className:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
  },
  changed: {
    label: "Changed",
    className:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200",
  },
  unchanged: {
    label: "Unchanged",
    className: "border-border bg-muted text-foreground",
  },
};

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function AuditLogDetailSheet({
  row,
  onOpenChange,
}: {
  row: AuditLogRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const diff = row ? buildAuditDiff(row.oldValue, row.newValue) : [];
  const href = row ? relatedEntityHref(row) : null;

  return (
    <Sheet open={row !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-4 sm:max-w-xl"
      >
        {row ? (
          <div className="space-y-5">
            <SheetHeader className="p-0 pr-8">
              <SheetTitle>Audit Log Details</SheetTitle>
              <SheetDescription>
                Read-only entry #{row.id}. Audit logs cannot be edited or
                deleted.
              </SheetDescription>
            </SheetHeader>

            <section className="space-y-2" aria-labelledby="audit-user-heading">
              <h3
                id="audit-user-heading"
                className="text-sm font-semibold"
              >
                User Information
              </h3>
              <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
                <dt className="text-muted-foreground">User</dt>
                <dd>{row.userName}</dd>
                <dt className="text-muted-foreground">Email</dt>
                <dd>{row.userEmail ?? "—"}</dd>
                <dt className="text-muted-foreground">User ID</dt>
                <dd>
                  {row.userId === null ? "System" : `#${row.userId}`}
                </dd>
                <dt className="text-muted-foreground">IP Address</dt>
                <dd>{row.ipAddress ?? "—"}</dd>
              </dl>
            </section>

            <section
              className="space-y-2"
              aria-labelledby="audit-action-heading"
            >
              <h3
                id="audit-action-heading"
                className="text-sm font-semibold"
              >
                Action Description
              </h3>
              <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
                <dt className="text-muted-foreground">Action</dt>
                <dd>
                  {row.actionLabel} ({row.action})
                </dd>
                <dt className="text-muted-foreground">Entity Type</dt>
                <dd>{row.entityType}</dd>
                <dt className="text-muted-foreground">Entity ID</dt>
                <dd>{row.entityId === null ? "—" : `#${row.entityId}`}</dd>
                <dt className="text-muted-foreground">Timestamp</dt>
                <dd>{formatDateTime(row.createdAt)}</dd>
                <dt className="text-muted-foreground">Description</dt>
                <dd className="break-words">{row.description}</dd>
              </dl>
            </section>

            <section
              className="space-y-2"
              aria-labelledby="audit-related-heading"
            >
              <h3
                id="audit-related-heading"
                className="text-sm font-semibold"
              >
                Related Entity
              </h3>
              {href ? (
                <Link
                  href={href}
                  className="text-sm font-medium underline-offset-4 hover:underline"
                >
                  View {row.entityType} #{row.entityId}
                </Link>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No related entity link available for{" "}
                  {row.entityId === null
                    ? row.entityType
                    : `${row.entityType} #${row.entityId}`}
                  .
                </p>
              )}
            </section>

            <section
              className="space-y-2"
              aria-labelledby="audit-values-heading"
            >
              <h3
                id="audit-values-heading"
                className="text-sm font-semibold"
              >
                Value Changes
              </h3>
              {diff.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No value changes recorded for this entry.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Audit value changes</caption>
                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Field
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Previous Values
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          New Values
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Change
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {diff.map((entry) => {
                        const meta = CHANGE_META[entry.change];
                        return (
                          <tr
                            key={entry.key}
                            data-change={entry.change}
                            className={cn(
                              "border-t align-top",
                              entry.change === "added" && "bg-green-50/50",
                              entry.change === "removed" && "bg-red-50/50",
                              entry.change === "changed" && "bg-amber-50/50",
                            )}
                          >
                            <td className="px-3 py-2 font-medium">
                              {entry.field}
                            </td>
                            <td className="break-all px-3 py-2">
                              {entry.before ?? "—"}
                            </td>
                            <td className="break-all px-3 py-2">
                              {entry.after ?? "—"}
                            </td>
                            <td className="px-3 py-2">
                              <Badge
                                variant="outline"
                                className={cn("font-medium", meta.className)}
                              >
                                {meta.label}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export function AdminAuditLogs() {
  const table = useTableState(TABLE_DEFAULTS);
  const [selected, setSelected] = React.useState<AuditLogRow | null>(null);

  const logsQuery = useQuery({
    queryKey: AUDIT_LOGS_QUERY_KEY,
    queryFn: ({ signal }) => getAuditLogs({ signal }),
  });
  const usersQuery = useQuery({
    queryKey: USERS_QUERY_KEY,
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });

  const rows = React.useMemo(
    () => buildAuditLogRows(logsQuery.data ?? [], usersQuery.data ?? []),
    [logsQuery.data, usersQuery.data],
  );

  const filters: AuditFilters = React.useMemo(
    () => ({
      userId: table.filters.userId,
      action: table.filters.action,
      entityType: table.filters.entityType,
      entityId: table.filters.entityId,
      from: table.filters.from,
      to: table.filters.to,
    }),
    [table.filters],
  );

  const options = React.useMemo(() => buildAuditFilterOptions(rows), [rows]);
  const userOptions = React.useMemo(() => {
    const map = new Map<number, string>();
    for (const user of usersQuery.data ?? []) {
      map.set(user.id, user.fullName);
    }
    for (const row of rows) {
      if (row.userId !== null && !map.has(row.userId)) {
        map.set(row.userId, row.userName);
      }
    }
    return [...map.entries()].sort(
      (left, right) =>
        left[1].localeCompare(right[1], undefined, { sensitivity: "base" }) ||
        left[0] - right[0],
    );
  }, [rows, usersQuery.data]);

  const filteredRows = React.useMemo(
    () => filterAuditLogRows(rows, filters),
    [rows, filters],
  );
  const sortedRows = React.useMemo(
    () =>
      sortAuditLogRows(
        filteredRows,
        table.sortBy ?? "createdAt",
        table.direction,
      ),
    [filteredRows, table.sortBy, table.direction],
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / table.size));
  const safePage = Math.min(table.page, totalPages);
  const pagedRows = sortedRows.slice(
    (safePage - 1) * table.size,
    safePage * table.size,
  );

  const isLoading = logsQuery.isPending || usersQuery.isPending;
  const hasFilters = hasActiveAuditFilters(filters);

  const activeFilters: ActiveFilter[] = [];
  if (filters.userId) {
    const userName =
      filters.userId.toLowerCase() === "system"
        ? "System"
        : userOptions.find(([id]) => String(id) === filters.userId)?.[1] ??
          `User #${filters.userId}`;
    activeFilters.push({ key: "userId", label: "User", value: userName });
  }
  if (filters.action) {
    activeFilters.push({
      key: "action",
      label: "Action",
      value: humanizeAuditAction(filters.action),
    });
  }
  if (filters.entityType) {
    activeFilters.push({
      key: "entityType",
      label: "Entity Type",
      value: filters.entityType,
    });
  }
  if (filters.entityId) {
    activeFilters.push({
      key: "entityId",
      label: "Entity ID",
      value: filters.entityId,
    });
  }
  if (filters.from) {
    activeFilters.push({ key: "from", label: "From", value: filters.from });
  }
  if (filters.to) {
    activeFilters.push({ key: "to", label: "To", value: filters.to });
  }

  const columns: readonly DataTableColumn<AuditLogRow>[] = [
    {
      id: "createdAt",
      header: "Timestamp",
      sortable: true,
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      id: "userName",
      header: "User",
      sortable: true,
      cell: (row) => (
        <span
          className="font-medium"
          title={row.userEmail ?? undefined}
        >
          {row.userName}
        </span>
      ),
    },
    {
      id: "actionLabel",
      header: "Action",
      sortable: true,
      cell: (row) => (
        <span title={row.action}>{row.actionLabel}</span>
      ),
    },
    {
      id: "entityType",
      header: "Entity Type",
      sortable: true,
      cell: (row) => row.entityType,
    },
    {
      id: "entityId",
      header: "Entity ID",
      sortable: true,
      cell: (row) => <span className="tabular-nums">{row.entityId ?? "—"}</span>,
    },
    {
      id: "description",
      header: "Description",
      cell: (row) => (
        <span
          className="block max-w-64 truncate text-sm"
          title={row.description}
        >
          {row.description}
        </span>
      ),
    },
    {
      id: "ipAddress",
      header: "IP Address",
      sortable: true,
      cell: (row) => (
        <span className="tabular-nums">{row.ipAddress ?? "—"}</span>
      ),
    },
  ];

  const retry = () => {
    void logsQuery.refetch();
    void usersQuery.refetch();
  };

  if (logsQuery.isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">Activity Logs</h1>
        <ErrorState
          title="Could not load audit logs"
          description={errorMessage(logsQuery.error)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Activity Logs</h1>
        <p className="text-sm text-muted-foreground">
          Review system-wide audit entries for sensitive user and ticket
          actions.
        </p>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Audit logs are read-only and cannot be edited or deleted from the UI.
        The backend only filters by user or by entity (never combined) and has
        no action or date parameters, so this page loads every page and applies
        action and date filters in your browser alongside user and entity
        filters.
      </p>

      {usersQuery.isError ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>
            User directory unavailable; showing user IDs where names cannot be
            resolved
            {errorMessage(usersQuery.error)
              ? ` (${errorMessage(usersQuery.error)})`
              : ""}
            .
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={usersQuery.isFetching}
            onClick={() => void usersQuery.refetch()}
          >
            Retry user directory
          </Button>
        </div>
      ) : null}

      <div className="space-y-4">
        <FilterPanel
          defaultOpen
          activeFilters={activeFilters}
          onRemoveFilter={(key) => table.setFilter(key, null)}
          onClearAll={hasFilters ? table.clearFilters : undefined}
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="audit-filter-user">User</Label>
              <select
                id="audit-filter-user"
                value={filters.userId ?? ""}
                onChange={(event) =>
                  table.setFilter("userId", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All users</option>
                {userOptions.map(([id, name]) => (
                  <option key={id} value={String(id)}>
                    {name}
                  </option>
                ))}
                <option value="system">System</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-filter-action">Action Type</Label>
              <select
                id="audit-filter-action"
                value={filters.action ?? ""}
                onChange={(event) =>
                  table.setFilter("action", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All actions</option>
                {options.actions.map((action) => (
                  <option key={action} value={action}>
                    {humanizeAuditAction(action)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-filter-entity-type">Entity Type</Label>
              <select
                id="audit-filter-entity-type"
                value={filters.entityType ?? ""}
                onChange={(event) =>
                  table.setFilter("entityType", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All entity types</option>
                {options.entityTypes.map((entityType) => (
                  <option key={entityType} value={entityType}>
                    {entityType}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-filter-entity-id">Entity ID</Label>
              <Input
                id="audit-filter-entity-id"
                inputMode="numeric"
                placeholder="e.g. 42"
                value={filters.entityId ?? ""}
                onChange={(event) =>
                  table.setFilter("entityId", event.target.value || null)
                }
              />
            </div>
          </div>

          <DateRangePicker
            from={filters.from ?? ""}
            to={filters.to ?? ""}
            onChange={(range) =>
              table.setFilters({
                from: range.from || null,
                to: range.to || null,
              })
            }
          />

          {hasFilters ? (
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={table.clearFilters}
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
            caption="audit logs"
            loading={isLoading}
            sort={{ sortBy: table.sortBy, direction: table.direction }}
            onSortChange={table.setSort}
            mobileTitle={(row) => (
              <span className="font-medium">{row.actionLabel}</span>
            )}
            rowActions={(row) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`View audit log ${row.id}`}
                onClick={() => setSelected(row)}
              >
                <Eye aria-hidden="true" />
                View
              </Button>
            )}
            empty={
              logsQuery.data?.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No audit logs yet"
                  description="Audit entries appear here as users and tickets change."
                />
              ) : (
                <EmptyState
                  icon={ClipboardList}
                  title="No audit logs match your filters"
                  description="Adjust or clear the filters to see more audit entries."
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={table.clearFilters}
                    >
                      Clear filters
                    </Button>
                  }
                />
              )
            }
          />

          {!isLoading && sortedRows.length > 0 ? (
            <Pagination
              page={safePage}
              pageSize={table.size}
              total={sortedRows.length}
              onPageChange={table.setPage}
              onPageSizeChange={table.setSize}
            />
          ) : null}
        </CardContent>
      </Card>

      <AuditLogDetailSheet
        row={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      />
    </div>
  );
}
