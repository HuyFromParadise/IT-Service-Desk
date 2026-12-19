"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  CircleCheck,
  Clock,
  Loader,
  Sparkles,
  Tickets,
  type LucideIcon,
} from "lucide-react";
import {
  DateRangePicker,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  Pagination,
  StatCard,
  type ActiveFilter,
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
import {
  SLA_STATUSES,
  SLA_STATUS_META,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
  type SlaStatus,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import { toast } from "sonner";
import { changeTicketStatus } from "@/features/ticket-detail/api";
import { useDebounce } from "@/hooks/use-debounce";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import { getMyAssignedTickets } from "@/features/tickets/api";
import { TicketTable } from "@/features/tickets/components/ticket-table";
import {
  AGENT_TICKET_FILTER_KEYS,
  countAgentAssignedSummary,
  filterAgentTickets,
  sortAgentTickets,
  type AgentTicketFilters,
} from "../filters";

const ASSIGNED_TABLE_DEFAULTS = {
  page: 1,
  size: 10,
  sortBy: "updatedAt",
  direction: "DESC" as const,
  filterKeys: AGENT_TICKET_FILTER_KEYS,
};

const SUMMARY_CARDS: readonly {
  key: keyof ReturnType<typeof countAgentAssignedSummary>;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "total", title: "Total Assigned", icon: Tickets },
  { key: "NEW", title: "New", icon: Sparkles },
  { key: "IN_PROGRESS", title: "In Progress", icon: Loader },
  { key: "WAITING_FOR_EMPLOYEE", title: "Waiting for Employee", icon: Clock },
  { key: "RESOLVED", title: "Resolved", icon: CircleCheck },
  { key: "OVERDUE", title: "Overdue", icon: Archive },
];

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function truncateFilterValue(value: string, max = 40): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

interface FilterTextInputProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onCommit: (value: string) => void;
}

/** Local draft keeps typing responsive while the URL-backed filter catches up. */
function FilterTextInput({
  id,
  label,
  value,
  placeholder,
  onCommit,
}: FilterTextInputProps) {
  const [draft, setDraft] = React.useState(value);
  const [previousValue, setPreviousValue] = React.useState(value);

  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(value);
  }

  const debounced = useDebounce(draft, 300);
  const onCommitRef = React.useRef(onCommit);
  const committedRef = React.useRef(value);

  React.useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  React.useEffect(() => {
    if (value === draft) committedRef.current = value;
  }, [value, draft]);

  React.useEffect(() => {
    if (debounced === committedRef.current) return;
    committedRef.current = debounced;
    onCommitRef.current(debounced);
  }, [debounced]);

  const commitNow = () => {
    if (committedRef.current === draft) return;
    committedRef.current = draft;
    onCommit(draft);
  };

  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="search"
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitNow}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitNow();
          }
        }}
      />
    </div>
  );
}

export function AgentMyTicketsView() {
  const table = useTableState(ASSIGNED_TABLE_DEFAULTS);
  const filters = table.filters as AgentTicketFilters;
  const queryClient = useQueryClient();

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "assigned-to-me"],
    queryFn: getMyAssignedTickets,
  });

  const statusMutation = useMutation({
    mutationFn: (ticketId: number) =>
      changeTicketStatus(ticketId, "IN_PROGRESS"),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["tickets", "assigned-to-me"],
      });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Ticket moved to In Progress");
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not update the ticket.");
    },
  });

  const allTickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const summary = countAgentAssignedSummary(allTickets);

  const categoryOptions = React.useMemo(() => {
    const byId = new Map<number, string>();
    for (const ticket of allTickets) {
      if (ticket.categoryId !== null && !byId.has(ticket.categoryId)) {
        byId.set(
          ticket.categoryId,
          ticket.categoryName ?? `Category ${ticket.categoryId}`,
        );
      }
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [allTickets]);

  const categoryNames = React.useMemo(
    () =>
      new Map(categoryOptions.map((option) => [String(option.id), option.name])),
    [categoryOptions],
  );

  const activeFilters: ActiveFilter[] = [];
  for (const key of AGENT_TICKET_FILTER_KEYS) {
    const raw = filters[key];
    if (!raw) continue;

    let label: string = key;
    let display: string = raw;
    if (key === "ticketNumber") label = "Ticket number";
    else if (key === "keyword") label = "Keyword";
    else if (key === "status") {
      label = "Status";
      display = TICKET_STATUS_META[raw as TicketStatus]?.label ?? raw;
    } else if (key === "priority") {
      label = "Priority";
      display = TICKET_PRIORITY_META[raw as TicketPriority]?.label ?? raw;
    } else if (key === "categoryId") {
      label = "Category";
      display = categoryNames.get(raw) ?? raw;
    } else if (key === "slaStatus") {
      label = "SLA status";
      display = SLA_STATUS_META[raw as SlaStatus]?.label ?? raw;
    } else if (key === "createdFrom") label = "Created from";
    else if (key === "createdTo") label = "Created to";

    activeFilters.push({
      key,
      label,
      value: truncateFilterValue(display),
    });
  }

  const filtered = filterAgentTickets(allTickets, filters);
  const sorted = sortAgentTickets(filtered, table.sortBy, table.direction);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const detailHref = (ticket: TicketResponse) =>
    `/agent/my-tickets?ticket=${ticket.id}`;

  const renderRowActions = (ticket: TicketResponse) => {
    const pending =
      statusMutation.isPending && statusMutation.variables === ticket.id;
    const canStart = ticket.status === "OPEN";
    const canContinue =
      ticket.status === "WAITING_FOR_EMPLOYEE" ||
      ticket.status === "REOPENED";

    return (
      <div className="flex items-center justify-end gap-1.5">
        <Link
          href={detailHref(ticket)}
          aria-label={`View details for ${ticket.ticketNumber}`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          View Details
        </Link>
        {canStart || canContinue ? (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => statusMutation.mutate(ticket.id)}
          >
            {canStart ? "Start Working" : "Continue Working"}
          </Button>
        ) : null}
      </div>
    );
  };

  const renderEmpty = () => {
    if (allTickets.length === 0) {
      return (
        <EmptyState
          title="No tickets assigned"
          description="Tickets assigned to you by managers will appear here."
        />
      );
    }

    return (
      <EmptyState
        title="No tickets match your filters"
        description="Try changing or clearing your filters to see more tickets."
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

  const hasError = ticketsQuery.isError;
  const isLoading = ticketsQuery.isPending;

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            My Assigned Tickets
          </h1>
          <p className="text-sm text-muted-foreground">
            Everything currently assigned to you, with SLA urgency at a glance.
          </p>
        </div>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load your tickets"
          description={errorMessage(ticketsQuery.error)}
          onRetry={() => void ticketsQuery.refetch()}
        />
      ) : isLoading ? (
        <LoadingState label="Loading assigned tickets" rows={6} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">Assignment summary</h2>
            <div
              role="region"
              aria-label="Assignment summary"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {SUMMARY_CARDS.map((card) => (
                <StatCard
                  key={card.key}
                  title={card.title}
                  value={summary[card.key]}
                  icon={card.icon}
                  className="min-w-0"
                />
              ))}
            </div>
          </section>

          <FilterPanel
            defaultOpen
            activeFilters={activeFilters}
            onRemoveFilter={(key) => table.setFilter(key, null)}
            onClearAll={table.clearFilters}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FilterTextInput
                id="filter-ticket-number"
                label="Ticket number"
                value={filters.ticketNumber ?? ""}
                placeholder="e.g. SD-1001"
                onCommit={(value) => table.setFilter("ticketNumber", value)}
              />
              <FilterTextInput
                id="filter-keyword"
                label="Keyword"
                value={filters.keyword ?? ""}
                placeholder="Search subject, number or requester"
                onCommit={(value) => table.setFilter("keyword", value)}
              />

              <div className="min-w-0 space-y-2">
                <Label htmlFor="filter-status">Status</Label>
                <select
                  id="filter-status"
                  value={filters.status ?? ""}
                  onChange={(event) =>
                    table.setFilter("status", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All statuses</option>
                  {TICKET_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {TICKET_STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="filter-priority">Priority</Label>
                <select
                  id="filter-priority"
                  value={filters.priority ?? ""}
                  onChange={(event) =>
                    table.setFilter("priority", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All priorities</option>
                  {TICKET_PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {TICKET_PRIORITY_META[priority].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="filter-category">Category</Label>
                <select
                  id="filter-category"
                  value={filters.categoryId ?? ""}
                  onChange={(event) =>
                    table.setFilter("categoryId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All categories</option>
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={String(category.id)}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="filter-sla-status">SLA status</Label>
                <select
                  id="filter-sla-status"
                  value={filters.slaStatus ?? ""}
                  onChange={(event) =>
                    table.setFilter("slaStatus", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All SLA statuses</option>
                  {SLA_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {SLA_STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2 sm:col-span-2 lg:col-span-3">
                <DateRangePicker
                  from={filters.createdFrom ?? ""}
                  to={filters.createdTo ?? ""}
                  onChange={(range) =>
                    table.setFilters({
                      createdFrom: range.from,
                      createdTo: range.to,
                    })
                  }
                />
              </div>
            </div>
          </FilterPanel>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Assigned Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              <TicketTable
                data={pageRows}
                caption="Assigned tickets"
                detailHref={detailHref}
                showCreatedBy
                sort={{ sortBy: table.sortBy, direction: table.direction }}
                onSortChange={table.setSort}
                empty={renderEmpty()}
                rowActions={renderRowActions}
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
