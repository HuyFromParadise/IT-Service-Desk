"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  CircleCheck,
  Tag,
  Ticket,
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
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { getAdminTickets } from "@/features/admin-dashboard/api";
import { getDepartments } from "@/features/admin-departments/api";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  CategoryResponse,
  SortDirection,
} from "@/types/api";
import {
  getCategories,
  updateCategoryStatus,
} from "../api";
import { invalidateCategoryCaches } from "../cache";
import {
  DEFAULT_CATEGORY_FILTERS,
  buildCategoryRows,
  filterCategoryRows,
  hasActiveCategoryFilters,
  sortCategoryRows,
  summarizeCategories,
  type CategoryFilters,
  type CategoryRow,
  type CategoryStatus,
} from "../model";
import { CategoryFormDialog } from "./category-form-dialog";

const CATEGORIES_QUERY_KEY = ["categories", "admin", "all"] as const;

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function CategoryStatusBadge({ active }: { active: boolean }) {
  const status: CategoryStatus = active ? "ACTIVE" : "INACTIVE";
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        active
          ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300"
          : "border-border bg-muted text-foreground",
      )}
    >
      {status === "ACTIVE" ? "Active" : "Inactive"}
    </Badge>
  );
}

export function CategoriesList() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = React.useState<CategoryFilters>(
    DEFAULT_CATEGORY_FILTERS,
  );
  const [searchResetKey, setSearchResetKey] = React.useState(0);
  const [sortBy, setSortBy] = React.useState("name");
  const [direction, setDirection] = React.useState<SortDirection>("ASC");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  // undefined = closed, null = create, row = edit
  const [formState, setFormState] = React.useState<
    CategoryRow | null | undefined
  >(undefined);
  const [statusTarget, setStatusTarget] = React.useState<CategoryRow | null>(
    null,
  );

  const categoriesQuery = useQuery({
    queryKey: CATEGORIES_QUERY_KEY,
    queryFn: ({ signal }) =>
      getCategories({ includeInactive: true, signal }),
  });
  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });

  const rows = React.useMemo(
    () =>
      buildCategoryRows(categoriesQuery.data ?? [], ticketsQuery.data ?? []),
    [categoriesQuery.data, ticketsQuery.data],
  );
  const summary = React.useMemo(() => summarizeCategories(rows), [rows]);
  const filteredRows = React.useMemo(
    () => filterCategoryRows(rows, filters),
    [rows, filters],
  );
  const sortedRows = React.useMemo(
    () => sortCategoryRows(filteredRows, sortBy, direction),
    [filteredRows, sortBy, direction],
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const ticketsUnavailable = ticketsQuery.isError;
  const isLoading =
    categoriesQuery.isPending ||
    ticketsQuery.isPending ||
    departmentsQuery.isPending;
  const isError = categoriesQuery.isError;

  const retry = () => {
    void categoriesQuery.refetch();
    void ticketsQuery.refetch();
    void departmentsQuery.refetch();
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      updateCategoryStatus(id, active),
    onSuccess: (updated) => {
      queryClient.setQueryData<CategoryResponse[]>(
        CATEGORIES_QUERY_KEY,
        (current) =>
          current?.map((category) =>
            category.id === updated.id ? updated : category,
          ),
      );
      invalidateCategoryCaches(queryClient);
      setStatusTarget(null);
      toast.success(
        updated.active ? "Category activated" : "Category deactivated",
      );
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not update category status");
    },
  });

  const updateFilters = (patch: Partial<CategoryFilters>) => {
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

  const columns: readonly DataTableColumn<CategoryRow>[] = [
    {
      id: "name",
      header: "Category Name",
      sortable: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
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
      id: "ticketCount",
      header: "Number of Tickets",
      sortable: true,
      cell: (row) => (
        <span className="tabular-nums">
          {ticketsUnavailable ? "—" : row.ticketCount}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      cell: (row) => <CategoryStatusBadge active={row.active} />,
    },
    {
      id: "createdAt",
      header: "Created Date",
      sortable: true,
      cell: (row) => formatDate(row.createdAt),
    },
  ];

  const hasFilters = hasActiveCategoryFilters(filters);
  const sort = { sortBy, direction };

  if (isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">Categories</h1>
        <ErrorState
          title="Could not load categories"
          description={errorMessage(categoriesQuery.error)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
          <p className="text-sm text-muted-foreground">
            Manage the ticket categories employees can choose when submitting
            a request.
          </p>
        </div>
        <Button type="button" onClick={() => setFormState(null)}>
          <Tag aria-hidden="true" />
          Create Category
        </Button>
      </header>

      {ticketsUnavailable ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>
            Ticket counts could not be loaded. Category management is still
            available, and deactivating never changes historical tickets.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void ticketsQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Ticket counts are derived from all tickets, including closed and
        cancelled ones. Deactivating a category hides it from new ticket forms
        but never deletes or changes historical tickets.
      </p>

      <section aria-label="Category summary">
        <h2 className="sr-only">Category summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Categories"
            value={summary.totalCategories}
            icon={Tag}
            loading={isLoading}
          />
          <StatCard
            title="Active Categories"
            value={summary.activeCategories}
            icon={CircleCheck}
            loading={isLoading}
          />
          <StatCard
            title="Inactive Categories"
            value={summary.inactiveCategories}
            icon={Archive}
            loading={isLoading}
          />
          <StatCard
            title="Categorized Tickets"
            value={ticketsUnavailable ? "—" : summary.categorizedTickets}
            icon={Ticket}
            loading={isLoading}
          />
        </div>
      </section>

      <div className="space-y-4">
        <SearchInput
          key={searchResetKey}
          label="Search categories"
          placeholder="Search by name, description or default department"
          onValueChange={(search) => updateFilters({ search })}
        />

        <FilterPanel defaultOpen activeFilters={[]} className="space-y-0">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="category-filter-status">Status</Label>
              <select
                id="category-filter-status"
                value={filters.status}
                onChange={(event) =>
                  updateFilters({
                    status: event.target.value as CategoryStatus | "",
                  })
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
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
                  setFilters(DEFAULT_CATEGORY_FILTERS);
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
            caption="categories"
            loading={isLoading}
            sort={sort}
            onSortChange={handleSort}
            mobileTitle={(row) => (
              <span className="font-medium">{row.name}</span>
            )}
            rowActions={(row) => (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Edit ${row.name}`}
                  onClick={() => setFormState(row)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${row.active ? "Deactivate" : "Activate"} ${
                    row.name
                  }`}
                  onClick={() => setStatusTarget(row)}
                >
                  {row.active ? "Deactivate" : "Activate"}
                </Button>
                <Link
                  href={`/admin/tickets?categoryId=${row.id}`}
                  aria-label={`View related tickets for ${row.name}`}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                  )}
                >
                  View Related Tickets
                </Link>
              </div>
            )}
            empty={
              rows.length === 0 ? (
                <EmptyState
                  icon={Tag}
                  title="No categories yet"
                  description="Create the first category so employees can classify tickets."
                  action={
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => setFormState(null)}
                    >
                      Create Category
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Tag}
                  title="No categories match your filters"
                  description="Adjust or reset the filters to see more categories."
                />
              )
            }
          />

          {!isLoading && sortedRows.length > 0 ? (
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

      {formState !== undefined ? (
        <CategoryFormDialog
          key={formState ? `edit-${formState.id}` : "create"}
          open
          onOpenChange={(open) => {
            if (!open) setFormState(undefined);
          }}
          category={formState ?? null}
          categories={rows}
          departments={departmentsQuery.data ?? []}
        />
      ) : null}

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open && !statusMutation.isPending) setStatusTarget(null);
        }}
        title={
          statusTarget?.active === false
            ? "Activate category?"
            : "Deactivate category?"
        }
        description={
          statusTarget
            ? statusTarget.active
              ? statusTarget.ticketCount > 0
                ? `${statusTarget.ticketCount} ticket${
                    statusTarget.ticketCount === 1 ? "" : "s"
                  } reference this category. Deactivating preserves those historical tickets and their category, but hides ${statusTarget.name} from new ticket forms.`
                : `No tickets reference ${statusTarget.name}. Deactivating hides it from new ticket forms.`
              : `Reactivate ${statusTarget.name} so employees can choose it again when creating tickets. Historical tickets are unchanged.`
            : undefined
        }
        confirmLabel={statusTarget?.active === false ? "Activate" : "Deactivate"}
        destructive={statusTarget?.active !== false}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (!statusTarget) return;
          statusMutation.mutate({
            id: statusTarget.id,
            active: !statusTarget.active,
          });
        }}
      />
    </div>
  );
}
