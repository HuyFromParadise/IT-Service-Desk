"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, CircleCheck, ClipboardList, ShieldCheck } from "lucide-react";
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  Pagination,
  PriorityBadge,
  StatCard,
  type ActiveFilter,
  type DataTableColumn,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
} from "@/constants/ticket";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SlaPolicyResponse, TicketPriority } from "@/types/api";
import { getSlaPolicies, updateSlaPolicy } from "../api";
import { invalidateSlaCaches } from "../cache";
import {
  DEFAULT_SLA_POLICY_FILTERS,
  SLA_FIXED_POLICY_DEFAULTS,
  SLA_POLICY_FILTER_KEYS,
  filterSlaPolicies,
  formatDurationHumanized,
  formatDurationPreview,
  sortSlaPolicies,
  summarizeSlaPolicies,
  toSlaPolicyStatusPayload,
  type SlaPolicyFilters,
  type SlaPolicyStatus,
} from "../model";
import { FilterSearchInput } from "./filter-search-input";
import { SlaPolicyFormDialog } from "./sla-policy-form-dialog";

const SLA_QUERY_KEY = ["sla", "policies"] as const;

const TABLE_DEFAULTS = {
  size: 10,
  sortBy: "priority",
  direction: "ASC" as const,
  filterKeys: SLA_POLICY_FILTER_KEYS,
};

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function PolicyStatusBadge({ active }: { active: boolean }) {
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
      {active ? "Active" : "Inactive"}
    </Badge>
  );
}

export function SlaPoliciesList() {
  const queryClient = useQueryClient();
  const table = useTableState(TABLE_DEFAULTS);
  // undefined = closed, null = create, policy = edit
  const [formState, setFormState] = React.useState<
    SlaPolicyResponse | null | undefined
  >(undefined);
  const [statusTarget, setStatusTarget] = React.useState<SlaPolicyResponse | null>(
    null,
  );

  const policiesQuery = useQuery({
    queryKey: SLA_QUERY_KEY,
    queryFn: ({ signal }) => getSlaPolicies({ signal }),
  });

  const policies = React.useMemo(
    () => policiesQuery.data ?? [],
    [policiesQuery.data],
  );

  const filters: SlaPolicyFilters = React.useMemo(() => {
    const priority = table.filters.priority;
    const status = table.filters.status;
    return {
      search: table.filters.search ?? DEFAULT_SLA_POLICY_FILTERS.search,
      priority:
        priority && (TICKET_PRIORITIES as readonly string[]).includes(priority)
          ? (priority as TicketPriority)
          : "",
      status:
        status === "ACTIVE" || status === "INACTIVE"
          ? (status as SlaPolicyStatus)
          : "",
    };
  }, [table.filters]);

  const summary = React.useMemo(() => summarizeSlaPolicies(policies), [policies]);
  const filtered = React.useMemo(
    () => filterSlaPolicies(policies, filters),
    [policies, filters],
  );
  const sorted = React.useMemo(
    () => sortSlaPolicies(filtered, table.sortBy, table.direction),
    [filtered, table.sortBy, table.direction],
  );

  const totalPages = Math.max(1, Math.ceil(sorted.length / table.size));
  const safePage = Math.min(table.page, totalPages);
  const paged = sorted.slice(
    (safePage - 1) * table.size,
    safePage * table.size,
  );

  const isLoading = policiesQuery.isPending;
  const isError = policiesQuery.isError;

  const activeFilters: ActiveFilter[] = [];
  if (filters.search) {
    activeFilters.push({
      key: "search",
      label: "Search",
      value: filters.search,
    });
  }
  if (filters.priority) {
    activeFilters.push({
      key: "priority",
      label: "Priority",
      value: TICKET_PRIORITY_META[filters.priority].label,
    });
  }
  if (filters.status) {
    activeFilters.push({ key: "status", label: "Status", value: filters.status });
  }

  const statusMutation = useMutation({
    mutationFn: (policy: SlaPolicyResponse) =>
      updateSlaPolicy(
        policy.id,
        toSlaPolicyStatusPayload(policy, !policy.active),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData<SlaPolicyResponse[]>(
        SLA_QUERY_KEY,
        (current) =>
          current?.map((policy) =>
            policy.id === updated.id ? updated : policy,
          ),
      );
      invalidateSlaCaches(queryClient);
      setStatusTarget(null);
      toast.success(
        updated.active ? "SLA policy activated" : "SLA policy deactivated",
      );
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not update SLA policy status");
    },
  });

  const columns: readonly DataTableColumn<SlaPolicyResponse>[] = [
    {
      id: "name",
      header: "Policy Name",
      sortable: true,
      cell: (policy) => <span className="font-medium">{policy.name}</span>,
    },
    {
      id: "priority",
      header: "Priority",
      sortable: true,
      cell: (policy) => (
        <PriorityBadge priority={policy.priority} showIcon={false} />
      ),
    },
    {
      id: "firstResponseMinutes",
      header: "First Response Time",
      sortable: true,
      cell: (policy) => (
        <span
          className="tabular-nums"
          title={formatDurationPreview(policy.firstResponseMinutes)}
        >
          {formatDurationHumanized(policy.firstResponseMinutes)}
        </span>
      ),
    },
    {
      id: "resolutionMinutes",
      header: "Resolution Time",
      sortable: true,
      cell: (policy) => (
        <span
          className="tabular-nums"
          title={formatDurationPreview(policy.resolutionMinutes)}
        >
          {formatDurationHumanized(policy.resolutionMinutes)}
        </span>
      ),
    },
    {
      id: "businessHours",
      header: "Business Hours Policy",
      cell: (policy) => (
        <span
          title={
            policy.priority === "CRITICAL"
              ? SLA_FIXED_POLICY_DEFAULTS.criticalOverride
              : `${SLA_FIXED_POLICY_DEFAULTS.workingDays}, ${SLA_FIXED_POLICY_DEFAULTS.businessHours}. Holidays: ${SLA_FIXED_POLICY_DEFAULTS.holidayCalendar}. Fixed by backend; not persisted per policy.`
          }
        >
          {policy.priority === "CRITICAL"
            ? "24/7 (Critical override)"
            : "Business hours"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      cell: (policy) => <PolicyStatusBadge active={policy.active} />,
    },
    {
      id: "createdAt",
      header: "Created Date",
      sortable: true,
      cell: (policy) => formatDate(policy.createdAt),
    },
  ];

  const retry = () => {
    void policiesQuery.refetch();
  };

  if (isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">SLA Policies</h1>
        <ErrorState
          title="Could not load SLA policies"
          description={errorMessage(policiesQuery.error)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">SLA Policies</h1>
          <p className="text-sm text-muted-foreground">
            Configure first response and resolution targets for each ticket
            priority.
          </p>
        </div>
        <Button type="button" onClick={() => setFormState(null)}>
          <ShieldCheck aria-hidden="true" />
          Create Policy
        </Button>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        SLA deadlines use the backend&apos;s fixed calendar: business hours{" "}
        {SLA_FIXED_POLICY_DEFAULTS.businessHours}, {SLA_FIXED_POLICY_DEFAULTS.workingDays}
        , holidays {SLA_FIXED_POLICY_DEFAULTS.holidayCalendar}; CRITICAL tickets
        use a 24/7 calendar. Descriptions, business hours, working days and
        holidays are not persisted per policy, and policies cannot be deleted
        from the UI — deactivate them instead.
      </p>

      <section aria-label="SLA policy summary">
        <h2 className="sr-only">SLA policy summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Policies"
            value={summary.total}
            icon={ClipboardList}
            loading={isLoading}
          />
          <StatCard
            title="Active Policies"
            value={summary.active}
            icon={CircleCheck}
            loading={isLoading}
          />
          <StatCard
            title="Inactive Policies"
            value={summary.inactive}
            icon={Archive}
            loading={isLoading}
          />
          <StatCard
            title="Covered Priorities"
            value={`${summary.coveredPriorities} / ${TICKET_PRIORITIES.length}`}
            icon={ShieldCheck}
            loading={isLoading}
          />
        </div>
      </section>

      <div className="space-y-4">
        <FilterSearchInput
          label="Search SLA policies"
          value={filters.search}
          placeholder="Search by policy name or priority"
          onCommit={(search) => table.setFilter("search", search)}
        />

        <FilterPanel
          defaultOpen
          activeFilters={activeFilters}
          onRemoveFilter={(key) => table.setFilter(key, null)}
          onClearAll={table.clearFilters}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sla-filter-priority">Priority</Label>
              <select
                id="sla-filter-priority"
                value={filters.priority}
                onChange={(event) =>
                  table.setFilter("priority", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All priorities</option>
                {TICKET_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {TICKET_PRIORITY_META[priority].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sla-filter-status">Status</Label>
              <select
                id="sla-filter-status"
                value={filters.status}
                onChange={(event) =>
                  table.setFilter("status", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
        </FilterPanel>
      </div>

      <Card className="min-w-0">
        <CardContent className="min-w-0 space-y-3 pt-6">
          <DataTable
            columns={columns}
            data={paged}
            getRowId={(policy) => String(policy.id)}
            caption="SLA policies"
            loading={isLoading}
            sort={{ sortBy: table.sortBy, direction: table.direction }}
            onSortChange={table.setSort}
            mobileTitle={(policy) => (
              <span className="font-medium">{policy.name}</span>
            )}
            rowActions={(policy) => (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Edit ${policy.name}`}
                  onClick={() => setFormState(policy)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${policy.active ? "Deactivate" : "Activate"} ${
                    policy.name
                  }`}
                  onClick={() => setStatusTarget(policy)}
                >
                  {policy.active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            )}
            empty={
              policies.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No SLA policies yet"
                description="Create the first SLA policy to define response and resolution targets."
                action={
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => setFormState(null)}
                  >
                    Create Policy
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ShieldCheck}
                title="No SLA policies match your filters"
                description="Adjust or clear the filters to see more policies."
              />
            )
            }
          />

          {!isLoading && sorted.length > 0 ? (
            <Pagination
              page={safePage}
              pageSize={table.size}
              total={sorted.length}
              onPageChange={table.setPage}
              onPageSizeChange={table.setSize}
            />
          ) : null}
        </CardContent>
      </Card>

      {formState !== undefined ? (
        <SlaPolicyFormDialog
          key={formState ? `edit-${formState.id}` : "create"}
          open
          onOpenChange={(open) => {
            if (!open) setFormState(undefined);
          }}
          policy={formState ?? null}
          policies={policies}
        />
      ) : null}

      <ConfirmationDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open && !statusMutation.isPending) setStatusTarget(null);
        }}
        title={
          statusTarget?.active === false
            ? "Activate SLA policy?"
            : "Deactivate SLA policy?"
        }
        description={
          statusTarget
            ? statusTarget.active
              ? `Deactivating ${statusTarget.name} removes its first response and resolution targets. New tickets and priority changes for this priority require an active SLA policy and will fail until another policy is active. Existing ticket SLA deadlines are not changed. The policy is kept for reference and can be reactivated later.`
              : `Reactivating ${statusTarget.name} restores its first response and resolution targets for new tickets and priority changes. Existing ticket SLA deadlines are not changed.`
            : undefined
        }
        confirmLabel={statusTarget?.active === false ? "Activate" : "Deactivate"}
        destructive={statusTarget?.active !== false}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (!statusTarget) return;
          statusMutation.mutate(statusTarget);
        }}
      />
    </div>
  );
}
