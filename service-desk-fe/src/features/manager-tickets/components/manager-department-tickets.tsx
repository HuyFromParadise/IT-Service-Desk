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
  TriangleExclamationPoint,
  UserMinus,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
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
import { useNow } from "@/features/manager-dashboard/use-now";
import { TicketTable } from "@/features/tickets/components/ticket-table";
import { useDebounce } from "@/hooks/use-debounce";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import {
  changeDepartmentTicketPriority,
  getDepartmentTickets,
} from "../api";
import {
  countManagerTicketSummary,
  filterManagerTickets,
  MANAGER_TICKET_FILTER_KEYS,
  sortManagerTickets,
  type ManagerTicketFilters,
  type ManagerTicketSummary,
} from "../model";
import { AssignAgentDialog } from "./assign-agent-dialog";
import { PriorityChangeDialog } from "./priority-change-dialog";

export const DEPARTMENT_TICKETS_QUERY_PREFIX = [
  "tickets",
  "manager",
  "department",
] as const;

export const DEPARTMENT_TICKETS_QUERY_KEY = [
  ...DEPARTMENT_TICKETS_QUERY_PREFIX,
  "list",
] as const;

const DEPARTMENT_TABLE_DEFAULTS = {
  page: 1,
  size: 10,
  sortBy: "createdAt",
  direction: "DESC" as const,
  filterKeys: MANAGER_TICKET_FILTER_KEYS,
};

const SUMMARY_CARDS: readonly {
  key: keyof ManagerTicketSummary;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "total", title: "Total Tickets", icon: Tickets },
  { key: "newTickets", title: "New", icon: Sparkles },
  { key: "unassigned", title: "Unassigned", icon: UserMinus },
  { key: "inProgress", title: "In Progress", icon: Loader },
  { key: "waitingForEmployee", title: "Waiting for Employee", icon: Clock },
  { key: "resolved", title: "Resolved", icon: CircleCheck },
  { key: "closed", title: "Closed", icon: Archive },
  { key: "overdue", title: "Overdue", icon: TriangleExclamationPoint },
];

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

const MANAGER_SORTABLE_COLUMNS = ["priority", "createdAt", "updatedAt"] as const;

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function truncateFilterValue(value: string, max = 40): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

interface Option {
  id: number;
  name: string;
}

function buildOptions(
  tickets: readonly TicketResponse[],
  idOf: (ticket: TicketResponse) => number | null,
  nameOf: (ticket: TicketResponse) => string | null,
  fallback: (id: number) => string,
): Option[] {
  const byId = new Map<number, string>();
  for (const ticket of tickets) {
    const id = idOf(ticket);
    if (id !== null && !byId.has(id)) {
      byId.set(id, nameOf(ticket) ?? fallback(id));
    }
  }
  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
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

interface PriorityVariables {
  ticketId: number;
  priority: TicketPriority;
  note: string;
}

export function ManagerDepartmentTickets() {
  const table = useTableState(DEPARTMENT_TABLE_DEFAULTS);
  const filters = table.filters as ManagerTicketFilters;
  const queryClient = useQueryClient();

  const [assigningTicket, setAssigningTicket] =
    React.useState<TicketResponse | null>(null);
  const [priorityTicket, setPriorityTicket] =
    React.useState<TicketResponse | null>(null);

  const ticketsQuery = useQuery({
    queryKey: DEPARTMENT_TICKETS_QUERY_KEY,
    queryFn: ({ signal }) => getDepartmentTickets({ signal }),
  });

  const now = useNow(ticketsQuery.dataUpdatedAt);

  const priorityMutation = useMutation<
    TicketResponse,
    Error,
    PriorityVariables,
    { previous?: TicketResponse[] }
  >({
    mutationFn: ({ ticketId, priority, note }) =>
      changeDepartmentTicketPriority(ticketId, priority, note),
    onMutate: async ({ ticketId, priority }) => {
      await queryClient.cancelQueries({
        queryKey: DEPARTMENT_TICKETS_QUERY_KEY,
      });
      const previous = queryClient.getQueryData<TicketResponse[]>(
        DEPARTMENT_TICKETS_QUERY_KEY,
      );
      queryClient.setQueryData<TicketResponse[]>(
        DEPARTMENT_TICKETS_QUERY_KEY,
        (current) =>
          current?.map((ticket) =>
            ticket.id === ticketId ? { ...ticket, priority } : ticket,
          ),
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          DEPARTMENT_TICKETS_QUERY_KEY,
          context.previous,
        );
      }
      toast.error(errorMessage(error) ?? "Could not update ticket priority");
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TicketResponse[]>(
        DEPARTMENT_TICKETS_QUERY_KEY,
        (current) =>
          current?.map((ticket) =>
            ticket.id === updated.id ? updated : ticket,
          ),
      );
      toast.success(
        `Priority for ${updated.ticketNumber} changed to ${
          TICKET_PRIORITY_META[updated.priority].label
        }`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["dashboard", "manager"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["ticket-detail", updated.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: DEPARTMENT_TICKETS_QUERY_PREFIX,
      });
    },
  });

  const allTickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const summary = React.useMemo(
    () => countManagerTicketSummary(allTickets, now),
    [allTickets, now],
  );

  const categoryOptions = React.useMemo(
    () =>
      buildOptions(
        allTickets,
        (ticket) => ticket.categoryId,
        (ticket) => ticket.categoryName,
        (id) => `Category ${id}`,
      ),
    [allTickets],
  );
  const agentOptions = React.useMemo(
    () =>
      buildOptions(
        allTickets,
        (ticket) => ticket.assignedToId,
        (ticket) => ticket.assignedToName,
        (id) => `Agent ${id}`,
      ),
    [allTickets],
  );
  const creatorOptions = React.useMemo(
    () =>
      buildOptions(
        allTickets,
        (ticket) => ticket.createdById,
        (ticket) => ticket.createdByName,
        (id) => `User ${id}`,
      ),
    [allTickets],
  );

  const categoryNames = React.useMemo(
    () =>
      new Map(categoryOptions.map((option) => [String(option.id), option.name])),
    [categoryOptions],
  );
  const agentNames = React.useMemo(
    () => new Map(agentOptions.map((option) => [String(option.id), option.name])),
    [agentOptions],
  );
  const creatorNames = React.useMemo(
    () =>
      new Map(creatorOptions.map((option) => [String(option.id), option.name])),
    [creatorOptions],
  );

  const activeFilters: ActiveFilter[] = [];
  for (const key of MANAGER_TICKET_FILTER_KEYS) {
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
    } else if (key === "assignedToId") {
      label = "Assigned agent";
      display =
        raw === "unassigned"
          ? "Unassigned"
          : (agentNames.get(raw) ?? raw);
    } else if (key === "createdById") {
      label = "Created by";
      display = creatorNames.get(raw) ?? raw;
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

  const filtered = filterManagerTickets(allTickets, filters);
  const sorted = sortManagerTickets(filtered, table.sortBy, table.direction);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const detailHref = (ticket: TicketResponse) =>
    `/manager/tickets?ticket=${ticket.id}`;
  const historyHref = (ticket: TicketResponse) =>
    `/manager/tickets?ticket=${ticket.id}&section=history`;

  const handlePriorityConfirm = (priority: TicketPriority, note: string) => {
    if (!priorityTicket) return;
    const ticketId = priorityTicket.id;
    setPriorityTicket(null);
    priorityMutation.mutate({ ticketId, priority, note });
  };

  const handleAssigned = (updated: TicketResponse) => {
    queryClient.setQueryData<TicketResponse[]>(
      DEPARTMENT_TICKETS_QUERY_KEY,
      (current) =>
        current?.map((ticket) =>
          ticket.id === updated.id ? updated : ticket,
        ),
    );
    setAssigningTicket(null);
    void queryClient.invalidateQueries({
      queryKey: ["dashboard", "manager"],
    });
    void queryClient.invalidateQueries({
      queryKey: DEPARTMENT_TICKETS_QUERY_PREFIX,
    });
    void queryClient.invalidateQueries({
      queryKey: ["manager", "department-agent-roster"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["ticket-detail", updated.id],
    });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  };

  const renderRowActions = (ticket: TicketResponse) => {
    const isReassign = ticket.assignedToId !== null;
    const isTerminal =
      ticket.status === "CLOSED" || ticket.status === "CANCELLED";
    const priorityPending =
      priorityMutation.isPending &&
      priorityMutation.variables?.ticketId === ticket.id;

    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Link
          href={detailHref(ticket)}
          aria-label={`View details for ${ticket.ticketNumber}`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          View
        </Link>
        <Link
          href={historyHref(ticket)}
          aria-label={`View history for ${ticket.ticketNumber}`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          History
        </Link>
        {!isTerminal ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`${isReassign ? "Reassign" : "Assign"} agent for ${
              ticket.ticketNumber
            }`}
            onClick={() => setAssigningTicket(ticket)}
          >
            {isReassign ? "Reassign" : "Assign"}
          </Button>
        ) : null}
        {!isTerminal ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Change priority for ${ticket.ticketNumber}`}
            disabled={priorityPending}
            onClick={() => setPriorityTicket(ticket)}
          >
            Change Priority
          </Button>
        ) : null}
      </div>
    );
  };

  const renderEmpty = () => {
    if (allTickets.length === 0) {
      return (
        <EmptyState
          title="No department tickets yet"
          description="Tickets created for your department will appear here."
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
            Department Tickets
          </h1>
          <p className="text-sm text-muted-foreground">
            Review and manage every ticket raised for your department.
          </p>
        </div>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load department tickets"
          description={errorMessage(ticketsQuery.error)}
          onRetry={() => void ticketsQuery.refetch()}
        />
      ) : isLoading ? (
        <LoadingState label="Loading department tickets" rows={6} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">Department ticket summary</h2>
            <div
              role="region"
              aria-label="Department ticket summary"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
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
                id="manager-filter-ticket-number"
                label="Ticket number"
                value={filters.ticketNumber ?? ""}
                placeholder="e.g. SD-1001"
                onCommit={(value) => table.setFilter("ticketNumber", value)}
              />
              <FilterTextInput
                id="manager-filter-keyword"
                label="Keyword"
                value={filters.keyword ?? ""}
                placeholder="Search subject, description or requester"
                onCommit={(value) => table.setFilter("keyword", value)}
              />

              <div className="min-w-0 space-y-2">
                <Label htmlFor="manager-filter-status">Status</Label>
                <select
                  id="manager-filter-status"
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
                <Label htmlFor="manager-filter-priority">Priority</Label>
                <select
                  id="manager-filter-priority"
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
                <Label htmlFor="manager-filter-category">Category</Label>
                <select
                  id="manager-filter-category"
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
                <Label htmlFor="manager-filter-agent">Assigned agent</Label>
                <select
                  id="manager-filter-agent"
                  value={filters.assignedToId ?? ""}
                  onChange={(event) =>
                    table.setFilter("assignedToId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All agents</option>
                  <option value="unassigned">Unassigned</option>
                  {agentOptions.map((agent) => (
                    <option key={agent.id} value={String(agent.id)}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="manager-filter-creator">Created by</Label>
                <select
                  id="manager-filter-creator"
                  value={filters.createdById ?? ""}
                  onChange={(event) =>
                    table.setFilter("createdById", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All requesters</option>
                  {creatorOptions.map((creator) => (
                    <option key={creator.id} value={String(creator.id)}>
                      {creator.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="manager-filter-sla">SLA status</Label>
                <select
                  id="manager-filter-sla"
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
              <CardTitle>All Department Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              <TicketTable
                data={pageRows}
                caption="Department tickets"
                detailHref={detailHref}
                showCreatedBy
                showAssignedAgent
                showUpdatedAt
                sortableColumns={MANAGER_SORTABLE_COLUMNS}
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

      {assigningTicket ? (
        <AssignAgentDialog
          ticket={assigningTicket}
          departmentTickets={allTickets}
          onClose={() => setAssigningTicket(null)}
          onAssigned={handleAssigned}
        />
      ) : null}

      {priorityTicket ? (
        <PriorityChangeDialog
          ticket={priorityTicket}
          onClose={() => setPriorityTicket(null)}
          onConfirm={handlePriorityConfirm}
        />
      ) : null}
    </div>
  );
}
