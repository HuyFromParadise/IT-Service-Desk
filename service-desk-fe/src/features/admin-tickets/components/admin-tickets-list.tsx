"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  CircleCheck,
  Clock,
  Loader,
  Sparkles,
  Tickets,
  TriangleExclamationPoint,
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
import { getCategories } from "@/features/admin-categories/api";
import { getAdminTickets } from "@/features/admin-dashboard/api";
import { getDepartments } from "@/features/admin-departments/api";
import { getAdminUsers } from "@/features/admin-users/api";
import { useNow } from "@/features/manager-dashboard/use-now";
import { useDebounce } from "@/hooks/use-debounce";
import { serializeTableState, useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import {
  ADMIN_TICKET_FILTER_KEYS,
  countAdminTicketSummary,
  filterAdminTickets,
  sortAdminTickets,
  type AdminTicketFilters,
  type AdminTicketSummary,
} from "../model";

const TABLE_DEFAULTS = {
  page: 1,
  size: 10,
  sortBy: "createdAt",
  direction: "DESC" as const,
  filterKeys: ADMIN_TICKET_FILTER_KEYS,
};

const SUMMARY_CARDS: readonly {
  key: keyof AdminTicketSummary;
  title: string;
  icon: LucideIcon;
}[] = [
  { key: "total", title: "Total Tickets", icon: Tickets },
  { key: "newTickets", title: "New Tickets", icon: Sparkles },
  { key: "inProgress", title: "In Progress", icon: Loader },
  { key: "waitingForEmployee", title: "Waiting for Employee", icon: Clock },
  { key: "resolved", title: "Resolved", icon: CircleCheck },
  { key: "closed", title: "Closed", icon: Archive },
  { key: "overdue", title: "Overdue", icon: TriangleExclamationPoint },
];

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function truncateFilterValue(value: string, max = 40): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

interface Option {
  id: number;
  name: string;
}

function buildOptions(
  fromDirectory: readonly Option[],
  fromTickets: readonly TicketResponse[],
  idOf: (ticket: TicketResponse) => number | null,
  nameOf: (ticket: TicketResponse) => string | null,
  fallback: (id: number) => string,
): Option[] {
  const byId = new Map<number, string>();
  for (const option of fromDirectory) byId.set(option.id, option.name);
  for (const ticket of fromTickets) {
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

export function AdminTicketsList() {
  const table = useTableState(TABLE_DEFAULTS);
  const filters = table.filters as AdminTicketFilters;

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories", "admin", "all"],
    queryFn: ({ signal }) =>
      getCategories({ includeInactive: true, signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });

  const tickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const now = useNow(ticketsQuery.dataUpdatedAt);
  const summary = React.useMemo(
    () => countAdminTicketSummary(tickets, now),
    [tickets, now],
  );

  const departmentOptions = React.useMemo(
    () =>
      buildOptions(
        (departmentsQuery.data ?? []).map((department) => ({
          id: department.id,
          name: department.name,
        })),
        tickets,
        (ticket) => ticket.departmentId,
        (ticket) => ticket.departmentName,
        (id) => `Department ${id}`,
      ),
    [departmentsQuery.data, tickets],
  );
  const categoryOptions = React.useMemo(
    () =>
      buildOptions(
        (categoriesQuery.data ?? []).map((category) => ({
          id: category.id,
          name: category.active ? category.name : `${category.name} (inactive)`,
        })),
        tickets,
        (ticket) => ticket.categoryId,
        (ticket) => ticket.categoryName,
        (id) => `Category ${id}`,
      ),
    [categoriesQuery.data, tickets],
  );
  const users = React.useMemo(
    () => usersQuery.data ?? [],
    [usersQuery.data],
  );
  const agentOptions = React.useMemo(
    () =>
      buildOptions(
        users
          .filter((user) => user.roles.includes("ROLE_AGENT"))
          .map((user) => ({ id: user.id, name: user.fullName })),
        tickets,
        (ticket) => ticket.assignedToId,
        (ticket) => ticket.assignedToName,
        (id) => `Agent ${id}`,
      ),
    [users, tickets],
  );
  const creatorOptions = React.useMemo(
    () =>
      buildOptions(
        users.map((user) => ({ id: user.id, name: user.fullName })),
        tickets,
        (ticket) => ticket.createdById,
        (ticket) => ticket.createdByName,
        (id) => `User ${id}`,
      ),
    [users, tickets],
  );

  const departmentNames = React.useMemo(
    () =>
      new Map(
        departmentOptions.map((option) => [String(option.id), option.name]),
      ),
    [departmentOptions],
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
  for (const key of ADMIN_TICKET_FILTER_KEYS) {
    const raw = filters[key];
    if (!raw) continue;

    let label: string = key;
    let display: string = raw;
    if (key === "ticketNumber") label = "Ticket number";
    else if (key === "keyword") label = "Keyword";
    else if (key === "departmentId") {
      label = "Department";
      display = departmentNames.get(raw) ?? raw;
    } else if (key === "categoryId") {
      label = "Category";
      display = categoryNames.get(raw) ?? raw;
    } else if (key === "priority") {
      label = "Priority";
      display = TICKET_PRIORITY_META[raw as TicketPriority]?.label ?? raw;
    } else if (key === "status") {
      label = "Status";
      display = TICKET_STATUS_META[raw as TicketStatus]?.label ?? raw;
    } else if (key === "assignedToId") {
      label = "Assigned agent";
      display =
        raw === "unassigned" ? "Unassigned" : (agentNames.get(raw) ?? raw);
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

  const filtered = React.useMemo(
    () => filterAdminTickets(tickets, filters),
    [tickets, filters],
  );
  const sorted = React.useMemo(
    () => sortAdminTickets(filtered, table.sortBy, table.direction),
    [filtered, table.sortBy, table.direction],
  );
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const ticketHref = (ticket: TicketResponse, section?: "history") => {
    const query = serializeTableState(
      {
        page: table.page,
        size: table.size,
        sortBy: table.sortBy,
        direction: table.direction,
        filters: table.filters,
      },
      TABLE_DEFAULTS,
    );
    const params = new URLSearchParams(query);
    params.set("ticket", String(ticket.id));
    if (section) params.set("section", section);
    return `/admin/tickets?${params.toString()}`;
  };
  const detailHref = (ticket: TicketResponse) => ticketHref(ticket);
  const historyHref = (ticket: TicketResponse) => ticketHref(ticket, "history");

  const columns: readonly DataTableColumn<TicketResponse>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      sortable: true,
      cell: (ticket) => (
        <Link
          href={detailHref(ticket)}
          className="font-medium underline-offset-4 hover:underline"
        >
          {ticket.ticketNumber}
        </Link>
      ),
    },
    {
      id: "title",
      header: "Subject",
      cell: (ticket) => (
        <span className="line-clamp-2 max-w-64">{ticket.title}</span>
      ),
    },
    {
      id: "categoryName",
      header: "Category",
      cell: (ticket) => ticket.categoryName ?? "—",
    },
    {
      id: "departmentName",
      header: "Department",
      cell: (ticket) => ticket.departmentName ?? "—",
    },
    {
      id: "createdByName",
      header: "Created By",
      cell: (ticket) => ticket.createdByName ?? "—",
    },
    {
      id: "assignedToName",
      header: "Assigned Agent",
      cell: (ticket) =>
        ticket.assignedToName ? (
          ticket.assignedToName
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        ),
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
      cell: (ticket) => <StatusBadge status={ticket.status} showIcon={false} />,
    },
    {
      id: "slaStatus",
      header: "SLA Status",
      sortable: true,
      cell: (ticket) =>
        ticket.slaStatus ? (
          <SlaBadge status={ticket.slaStatus} showIcon={false} />
        ) : (
          "—"
        ),
    },
    {
      id: "createdAt",
      header: "Created At",
      sortable: true,
      cell: (ticket) => formatDate(ticket.createdAt),
    },
    {
      id: "updatedAt",
      header: "Updated At",
      sortable: true,
      cell: (ticket) => formatDate(ticket.updatedAt),
    },
  ];

  const renderEmpty = () => {
    if (tickets.length === 0) {
      return (
        <EmptyState
          icon={Tickets}
          title="No tickets yet"
          description="Tickets raised across the organization will appear here."
        />
      );
    }
    return (
      <EmptyState
        icon={Tickets}
        title="No tickets match your filters"
        description="Adjust or reset the filters to see more tickets."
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

  const isLoading = ticketsQuery.isPending;
  const isError = ticketsQuery.isError;
  const auxiliaryError =
    departmentsQuery.isError || categoriesQuery.isError || usersQuery.isError;

  const retry = () => {
    void ticketsQuery.refetch();
    void departmentsQuery.refetch();
    void categoriesQuery.refetch();
    void usersQuery.refetch();
  };

  if (isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">All Tickets</h1>
        <ErrorState
          title="Could not load tickets"
          description={errorMessage(ticketsQuery.error)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">All Tickets</h1>
        <p className="text-sm text-muted-foreground">
          Monitor every support ticket across the organization.
        </p>
      </header>

      {auxiliaryError ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>
            Some department, category or user options could not be loaded.
            Filters still include values seen in tickets.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : null}

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Read-only monitoring view. Administrators can review and filter every
        ticket, but workflow actions are disabled here; agents and department
        managers perform those changes and they are recorded in the audit log.
      </p>

      {isLoading ? (
        <LoadingState label="Loading tickets" rows={6} />
      ) : (
        <>
          <section aria-label="Ticket summary">
            <h2 className="sr-only">Ticket summary</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
                id="admin-filter-ticket-number"
                label="Ticket number"
                value={filters.ticketNumber ?? ""}
                placeholder="e.g. SD-1001"
                onCommit={(value) => table.setFilter("ticketNumber", value)}
              />
              <FilterTextInput
                id="admin-filter-keyword"
                label="Keyword"
                value={filters.keyword ?? ""}
                placeholder="Search subject, description or people"
                onCommit={(value) => table.setFilter("keyword", value)}
              />

              <div className="min-w-0 space-y-2">
                <Label htmlFor="admin-filter-department">Department</Label>
                <select
                  id="admin-filter-department"
                  value={filters.departmentId ?? ""}
                  onChange={(event) =>
                    table.setFilter("departmentId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All departments</option>
                  {departmentOptions.map((department) => (
                    <option key={department.id} value={String(department.id)}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="admin-filter-category">Category</Label>
                <select
                  id="admin-filter-category"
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
                <Label htmlFor="admin-filter-priority">Priority</Label>
                <select
                  id="admin-filter-priority"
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
                <Label htmlFor="admin-filter-status">Status</Label>
                <select
                  id="admin-filter-status"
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
                <Label htmlFor="admin-filter-agent">Assigned agent</Label>
                <select
                  id="admin-filter-agent"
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
                <Label htmlFor="admin-filter-creator">Created by</Label>
                <select
                  id="admin-filter-creator"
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
                <Label htmlFor="admin-filter-sla">SLA status</Label>
                <select
                  id="admin-filter-sla"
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
              <CardTitle>All Tickets</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              <DataTable
                columns={columns}
                data={pageRows}
                getRowId={(ticket) => String(ticket.id)}
                caption="All tickets"
                loading={false}
                sort={{ sortBy: table.sortBy, direction: table.direction }}
                onSortChange={table.setSort}
                empty={renderEmpty()}
                rowActions={(ticket) => (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Link
                      href={detailHref(ticket)}
                      aria-label={`View details for ${ticket.ticketNumber}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                      )}
                    >
                      View
                    </Link>
                    <Link
                      href={historyHref(ticket)}
                      aria-label={`View history for ${ticket.ticketNumber}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                      )}
                    >
                      History
                    </Link>
                    {ticket.departmentId !== null ? (
                      <Link
                        href={`/admin/departments/${ticket.departmentId}`}
                        aria-label={`View department for ${ticket.ticketNumber}`}
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "sm" }),
                        )}
                      >
                        Department
                      </Link>
                    ) : (
                      <span className="px-2 text-xs text-muted-foreground">
                        No department
                      </span>
                    )}
                  </div>
                )}
                mobileTitle={(ticket) => (
                  <Link
                    href={detailHref(ticket)}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {ticket.ticketNumber} — {ticket.title}
                  </Link>
                )}
              />

              {total > 0 ? (
                <Pagination
                  page={currentPage}
                  pageSize={table.size}
                  total={total}
                  onPageChange={table.setPage}
                  onPageSizeChange={table.setSize}
                />
              ) : null}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
