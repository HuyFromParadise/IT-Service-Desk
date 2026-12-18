"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  CircleCheck,
  CircleDot,
  Clock,
  Eye,
  History,
  Loader,
  MessageSquarePlus,
  Plus,
  Reply,
  Sparkles,
  Tickets,
  type LucideIcon,
} from "lucide-react";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  Pagination,
  PriorityBadge,
  SlaBadge,
  StatCard,
  StatusBadge,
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
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import { getCategories } from "@/features/tickets/api";
import { useDebounce } from "@/hooks/use-debounce";
import { useTableState } from "@/hooks/use-table-state";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import { getMyTickets } from "../api";
import {
  buildTicketDetailHref,
  countMyRequestSummary,
  filterMyTickets,
  MY_REQUESTS_FILTER_KEYS,
  MY_REQUESTS_TABLE_DEFAULTS,
  sortMyTickets,
  type MyRequestSummary,
  type TicketDetailAction,
} from "../filters";

const NO_TICKETS: TicketResponse[] = [];

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

const SUMMARY_CARDS: readonly {
  key: keyof MyRequestSummary;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "total", title: "Total Requests", icon: Tickets },
  { key: "NEW", title: "New", icon: Sparkles },
  { key: "OPEN", title: "Open", icon: CircleDot },
  { key: "IN_PROGRESS", title: "In Progress", icon: Loader },
  { key: "WAITING_FOR_EMPLOYEE", title: "Waiting for My Response", icon: Clock },
  { key: "RESOLVED", title: "Resolved", icon: CircleCheck },
  { key: "CLOSED", title: "Closed", icon: Archive },
];

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return undefined;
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

/**
 * Local draft keeps typing responsive while the URL-backed filter catches up
 * after a short pause, Enter or blur.
 */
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

function TicketRowActions({
  ticket,
  search,
}: {
  ticket: TicketResponse;
  search: string;
}) {
  const actions: readonly {
    key: string;
    label: string;
    action: TicketDetailAction | null;
    icon: LucideIcon;
  }[] = [
    {
      key: "view",
      label: `View details for ${ticket.ticketNumber}`,
      action: null,
      icon: Eye,
    },
    {
      key: "comment",
      label: `Add comment to ${ticket.ticketNumber}`,
      action: "comment",
      icon: MessageSquarePlus,
    },
    {
      key: "respond",
      label: `Respond to agent for ${ticket.ticketNumber}`,
      action: "respond",
      icon: Reply,
    },
    {
      key: "history",
      label: `View history for ${ticket.ticketNumber}`,
      action: "history",
      icon: History,
    },
  ];

  return (
    <div className="flex items-center justify-end gap-0.5">
      {actions.map(({ key, label, action, icon: Icon }) => (
        <Link
          key={key}
          href={buildTicketDetailHref(ticket.id, action, search)}
          aria-label={label}
          title={label}
          className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
        >
          <Icon className="size-4" aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}

export function MyRequestsView() {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const table = useTableState(MY_REQUESTS_TABLE_DEFAULTS);
  const filters = table.filters;

  const ticketsQuery = useQuery({
    queryKey: ["my-requests", "tickets"],
    queryFn: getMyTickets,
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const allTickets = ticketsQuery.data ?? NO_TICKETS;
  const summary = countMyRequestSummary(allTickets);

  const categoryOptions = React.useMemo(() => {
    const byId = new Map<number, string>();
    for (const category of categoriesQuery.data ?? []) {
      if (category.active) byId.set(category.id, category.name);
    }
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
  }, [allTickets, categoriesQuery.data]);

  const categoryNames = React.useMemo(
    () => new Map(categoryOptions.map((option) => [String(option.id), option.name])),
    [categoryOptions],
  );

  const activeFilters: ActiveFilter[] = [];
  for (const key of MY_REQUESTS_FILTER_KEYS) {
    const raw = filters[key];
    if (!raw) continue;

    let label: string = key;
    let display: string = raw;
    if (key === "ticketNumber") {
      label = "Ticket number";
    } else if (key === "subject") {
      label = "Subject";
    } else if (key === "categoryId") {
      label = "Category";
      display = categoryNames.get(raw) ?? raw;
    } else if (key === "status") {
      label = "Status";
      display = TICKET_STATUS_META[raw as TicketStatus]?.label ?? raw;
    } else if (key === "priority") {
      label = "Priority";
      display = TICKET_PRIORITY_META[raw as TicketPriority]?.label ?? raw;
    } else if (key === "createdFrom") {
      label = "Created from";
    } else if (key === "createdTo") {
      label = "Created to";
    }

    activeFilters.push({
      key,
      label,
      value: truncateFilterValue(display),
    });
  }

  const filtered = filterMyTickets(allTickets, filters);
  const sorted = sortMyTickets(filtered, table.sortBy, table.direction);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const columns: readonly DataTableColumn<TicketResponse>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      sortable: true,
      cell: (ticket) => (
        <Link
          href={buildTicketDetailHref(ticket.id, null, search)}
          className="font-medium underline-offset-4 hover:underline"
        >
          {ticket.ticketNumber}
        </Link>
      ),
    },
    {
      id: "title",
      header: "Subject",
      sortable: true,
      hideOnMobile: true,
      cell: (ticket) => (
        <span className="line-clamp-2 max-w-64">{ticket.title}</span>
      ),
    },
    {
      id: "categoryName",
      header: "Category",
      sortable: true,
      cell: (ticket) => ticket.categoryName ?? "—",
    },
    {
      id: "priority",
      header: "Priority",
      sortable: true,
      cell: (ticket) => (
        <PriorityBadge priority={ticket.priority} showIcon={false} />
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      cell: (ticket) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={ticket.status} showIcon={false} />
          {ticket.slaStatus ? (
            <SlaBadge status={ticket.slaStatus} showIcon={false} />
          ) : null}
        </div>
      ),
    },
    {
      id: "assignedToName",
      header: "Assigned Agent",
      sortable: true,
      cell: (ticket) => ticket.assignedToName ?? "Unassigned",
    },
    {
      id: "createdAt",
      header: "Created Date",
      sortable: true,
      cell: (ticket) => formatDate(ticket.createdAt),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      sortable: true,
      cell: (ticket) => formatRelativeTime(ticket.updatedAt),
    },
  ];

  const renderEmpty = () => {
    if (allTickets.length === 0) {
      return (
        <EmptyState
          title="No requests yet"
          description="You have not submitted any support requests yet."
          action={
            <Link
              href="/employee/create-ticket"
              className={buttonVariants({ size: "sm" })}
            >
              Create your first ticket
            </Link>
          }
        />
      );
    }

    return (
      <EmptyState
        title="No requests match your filters"
        description="Try changing or clearing your filters to see more requests."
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
          <h1 className="text-2xl font-semibold tracking-tight">My Requests</h1>
          <p className="text-sm text-muted-foreground">
            Track all support requests you have submitted.
          </p>
        </div>
        <Link
          href="/employee/create-ticket"
          className={cn(buttonVariants({ size: "lg" }), "gap-2")}
        >
          <Plus className="size-4" aria-hidden="true" />
          Create New Ticket
        </Link>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load your requests"
          description={errorMessage(ticketsQuery.error)}
          onRetry={() => void ticketsQuery.refetch()}
        />
      ) : isLoading ? (
        <LoadingState label="Loading my requests" rows={6} />
      ) : (
        <>
          <section>
            <h2 className="sr-only">Request summary</h2>
            <div
              role="region"
              aria-label="Request summary"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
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
                id="filter-subject"
                label="Subject"
                value={filters.subject ?? ""}
                placeholder="Search by subject"
                onCommit={(value) => table.setFilter("subject", value)}
              />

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
              <CardTitle>Ticket List</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              <DataTable
                columns={columns}
                data={pageRows}
                getRowId={(ticket) => String(ticket.id)}
                caption="My requests"
                empty={renderEmpty()}
                sort={{
                  sortBy: table.sortBy,
                  direction: table.direction,
                }}
                onSortChange={table.setSort}
                rowActions={(ticket) => (
                  <TicketRowActions ticket={ticket} search={search} />
                )}
                actionsHeader="Actions"
                mobileTitle={(ticket) => (
                  <span className="flex flex-col gap-0.5">
                    <Link
                      href={buildTicketDetailHref(ticket.id, null, search)}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {ticket.ticketNumber}
                    </Link>
                    <span className="line-clamp-2 text-sm font-normal text-muted-foreground">
                      {ticket.title}
                    </span>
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
