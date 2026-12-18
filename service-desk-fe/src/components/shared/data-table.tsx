"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import type { SortDirection } from "@/types/api";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState } from "./states";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  headerClassName?: string;
  cellClassName?: string;
  /** Hide this column from the mobile card fallback. */
  hideOnMobile?: boolean;
}

export interface DataTableSort {
  sortBy: string | null;
  direction: SortDirection;
}

interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  data: readonly T[];
  getRowId: (row: T) => string;
  caption: string;
  loading?: boolean;
  rowsToLoad?: number;
  error?: ReactNode;
  onRetry?: () => void;
  empty?: ReactNode;
  sort?: DataTableSort;
  onSortChange?: (columnId: string) => void;
  rowActions?: (row: T) => ReactNode;
  actionsHeader?: string;
  /** Primary value shown as the mobile card heading. Defaults to the first column. */
  mobileTitle?: (row: T) => ReactNode;
  stickyHeader?: boolean;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  getRowId,
  caption,
  loading = false,
  rowsToLoad = 5,
  error,
  onRetry,
  empty,
  sort,
  onSortChange,
  rowActions,
  actionsHeader = "Actions",
  mobileTitle,
  stickyHeader = false,
  className,
}: DataTableProps<T>) {
  if (error) {
    return (
      <div className={cn("py-6", className)}>
        <ErrorState
          title={`Could not load ${caption.toLowerCase()}`}
          description={typeof error === "string" ? error : undefined}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (!loading && data.length === 0) {
    return (
      <div className={cn("py-6", className)}>
        {empty ?? <EmptyState title={`No ${caption.toLowerCase()} found`} />}
      </div>
    );
  }

  const cardColumns = columns.filter(
    (column) => !column.hideOnMobile && column.id !== columns[0]?.id,
  );
  const titleColumn = columns[0];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="hidden md:block">
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader
            className={cn(stickyHeader && "sticky top-0 z-10 bg-card")}
          >
            <TableRow>
              {columns.map((column) => {
                const isSorted = sort?.sortBy === column.id;
                const ariaSort = isSorted
                  ? sort?.direction === "ASC"
                    ? "ascending"
                    : "descending"
                  : "none";
                const SortIcon =
                  isSorted && sort?.direction === "ASC" ? ArrowUp : ArrowDown;

                return (
                  <TableHead
                    key={column.id}
                    aria-sort={column.sortable ? ariaSort : "none"}
                    className={column.headerClassName}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => onSortChange?.(column.id)}
                        className="inline-flex items-center gap-1 rounded-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        {column.header}
                        <SortIcon
                          aria-hidden="true"
                          className={cn(
                            "size-3",
                            !isSorted && "opacity-40",
                          )}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
              {rowActions ? (
                <TableHead className="text-right">{actionsHeader}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading
              ? Array.from({ length: rowsToLoad }, (_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    {columns.map((column) => (
                      <TableCell key={column.id}>
                        <Skeleton className="h-4 w-full max-w-40" />
                      </TableCell>
                    ))}
                    {rowActions ? (
                      <TableCell>
                        <Skeleton className="ml-auto h-4 w-16" />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))
              : data.map((row) => (
                  <TableRow key={getRowId(row)}>
                    {columns.map((column) => (
                      <TableCell
                        key={column.id}
                        className={column.cellClassName}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                    {rowActions ? (
                      <TableCell className="text-right">
                        {rowActions(row)}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </div>

      {loading ? (
        <LoadingState
          label={`Loading ${caption}`}
          rows={rowsToLoad}
          className="md:hidden"
        />
      ) : (
        <ul data-slot="data-table-cards" className="grid gap-3 md:hidden">
          {data.map((row) => (
            <li
              key={getRowId(row)}
              className="space-y-2 rounded-lg border bg-card p-3 text-sm"
            >
              <div className="font-medium">
                {mobileTitle
                  ? mobileTitle(row)
                  : titleColumn
                    ? titleColumn.cell(row)
                    : null}
              </div>
              {cardColumns.length > 0 ? (
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {cardColumns.map((column) => (
                    <div key={column.id} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">
                        {column.header}
                      </dt>
                      <dd className="truncate">{column.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {rowActions ? (
                <div className="flex justify-end border-t pt-2">
                  {rowActions(row)}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
