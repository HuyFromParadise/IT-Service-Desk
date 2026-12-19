"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  Pagination,
  type ActiveFilter,
  type DataTableColumn,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDepartmentAssignmentHistory } from "../api";
import {
  ASSIGNMENT_HISTORY_FILTER_KEYS,
  buildAssignmentHistoryRows,
  filterAssignmentHistory,
  sortAssignmentHistory,
  type AssignmentHistoryFilters,
  type AssignmentHistoryRow,
} from "../model";

const HISTORY_TABLE_DEFAULTS = {
  page: 1,
  size: 10,
  sortBy: "assignedAt",
  direction: "DESC" as const,
  filterKeys: ASSIGNMENT_HISTORY_FILTER_KEYS,
};

const NATIVE_SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

const SORTABLE_COLUMNS = ["ticketNumber", "assignedAt"] as const;

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function assignerKey(row: AssignmentHistoryRow): string {
  return row.assignedById === null ? "system" : String(row.assignedById);
}

export function ManagerAssignmentHistory() {
  const table = useTableState(HISTORY_TABLE_DEFAULTS);
  const filters = table.filters as AssignmentHistoryFilters;

  const historyQuery = useQuery({
    queryKey: ["tickets", "manager", "assignment-history"],
    queryFn: ({ signal }) => getDepartmentAssignmentHistory({ signal }),
  });

  const allRows = React.useMemo(
    () => buildAssignmentHistoryRows(historyQuery.data ?? []),
    [historyQuery.data],
  );

  const assignerOptions = React.useMemo(() => {
    const options = new Map<string, string>();
    for (const row of allRows) {
      const key = assignerKey(row);
      if (!options.has(key)) options.set(key, row.assignedBy);
    }
    return [...options.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }, [allRows]);

  const selectedAssignerName = React.useMemo(
    () =>
      assignerOptions.find((option) => option.value === filters.assignedById)
        ?.label ?? filters.assignedById,
    [assignerOptions, filters.assignedById],
  );

  const activeFilters: ActiveFilter[] = [];
  if (filters.ticketNumber) {
    activeFilters.push({
      key: "ticketNumber",
      label: "Ticket number",
      value: filters.ticketNumber,
    });
  }
  if (filters.agent) {
    activeFilters.push({ key: "agent", label: "Agent", value: filters.agent });
  }
  if (filters.assignedById) {
    activeFilters.push({
      key: "assignedById",
      label: "Assigned by",
      value: selectedAssignerName ?? filters.assignedById,
    });
  }
  if (filters.dateFrom) {
    activeFilters.push({
      key: "dateFrom",
      label: "From",
      value: filters.dateFrom,
    });
  }
  if (filters.dateTo) {
    activeFilters.push({
      key: "dateTo",
      label: "To",
      value: filters.dateTo,
    });
  }

  const filtered = filterAssignmentHistory(allRows, filters);
  const sorted = sortAssignmentHistory(
    filtered,
    table.sortBy,
    table.direction,
  );
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const columns: DataTableColumn<AssignmentHistoryRow>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      sortable: true,
      cell: (row) => (
        <Link
          href={`/manager/tickets?ticket=${row.ticketId}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.ticketNumber}
        </Link>
      ),
    },
    {
      id: "previousAgent",
      header: "Previous Agent",
      cell: (row) => row.previousAgent,
    },
    {
      id: "newAgent",
      header: "New Agent",
      cell: (row) => row.newAgent,
    },
    {
      id: "assignedBy",
      header: "Assigned By",
      cell: (row) => row.assignedBy,
    },
    {
      id: "note",
      header: "Assignment Note",
      cell: (row) => (
        <span className="line-clamp-2 max-w-64">{row.note ?? "No note"}</span>
      ),
    },
    {
      id: "assignedAt",
      header: "Assignment Date",
      sortable: true,
      cell: (row) => formatDateTime(row.assignedAt),
    },
  ];

  const renderEmpty = () => {
    if (allRows.length === 0) {
      return (
        <EmptyState
          title="No assignment history yet"
          description="Ticket assignments and reassignments in your department will appear here."
        />
      );
    }
    return (
      <EmptyState
        title="No assignment history matches your filters"
        description="Try changing or clearing your filters to see more assignment changes."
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
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Assignment History
          </h1>
          <p className="text-sm text-muted-foreground">
            Review every ticket assignment and reassignment made in your
            department.
          </p>
        </div>
        <Link
          href="/manager/assignments"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Assign Tickets
        </Link>
      </header>

      {historyQuery.isError ? (
        <ErrorState
          title="Could not load assignment history"
          description={errorMessage(historyQuery.error)}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : historyQuery.isPending ? (
        <LoadingState label="Loading assignment history" rows={6} />
      ) : allRows.length === 0 ? (
        <Card className="min-w-0">
          <CardContent className="min-w-0">{renderEmpty()}</CardContent>
        </Card>
      ) : (
        <>
          <FilterPanel
            defaultOpen
            activeFilters={activeFilters}
            onRemoveFilter={(key) => table.setFilter(key, null)}
            onClearAll={table.clearFilters}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="assignment-filter-ticket-number">
                  Ticket number
                </Label>
                <Input
                  id="assignment-filter-ticket-number"
                  type="search"
                  value={filters.ticketNumber ?? ""}
                  placeholder="e.g. SD-1001"
                  onChange={(event) =>
                    table.setFilter("ticketNumber", event.target.value)
                  }
                />
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="assignment-filter-agent">Agent</Label>
                <Input
                  id="assignment-filter-agent"
                  type="search"
                  value={filters.agent ?? ""}
                  placeholder="Search previous or new agent"
                  onChange={(event) =>
                    table.setFilter("agent", event.target.value)
                  }
                />
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="assignment-filter-assigner">Assigned By</Label>
                <select
                  id="assignment-filter-assigner"
                  value={filters.assignedById ?? ""}
                  onChange={(event) =>
                    table.setFilter("assignedById", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All assigners</option>
                  {assignerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2 sm:col-span-2 lg:col-span-3">
                <DateRangePicker
                  from={filters.dateFrom ?? ""}
                  to={filters.dateTo ?? ""}
                  onChange={(range) =>
                    table.setFilters({
                      dateFrom: range.from,
                      dateTo: range.to,
                    })
                  }
                />
              </div>
            </div>
          </FilterPanel>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Department Assignment History</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              <DataTable
                columns={columns}
                data={pageRows}
                getRowId={(row) => String(row.id)}
                caption="Department assignment history"
                sort={{ sortBy: table.sortBy, direction: table.direction }}
                onSortChange={(columnId) => {
                  if (
                    (SORTABLE_COLUMNS as readonly string[]).includes(columnId)
                  ) {
                    table.setSort(columnId);
                  }
                }}
                empty={renderEmpty()}
                mobileTitle={(row) => (
                  <span className="font-medium">
                    {row.ticketNumber}: {row.previousAgent} → {row.newAgent}
                  </span>
                )}
              />
              {total > 0 ? (
                <Pagination
                  page={currentPage}
                  pageSize={table.size}
                  total={total}
                  onPageChange={table.setPage}
                />
              ) : null}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
