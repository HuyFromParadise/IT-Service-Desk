"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  Pagination,
  type ActiveFilter,
} from "@/components/shared";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type TicketPriority,
} from "@/constants/ticket";
import { toApiError } from "@/lib/api-error";
import { getMyAssignedTickets } from "@/features/tickets/api";
import { TicketTable } from "@/features/tickets/components/ticket-table";
import { useTableState } from "@/hooks/use-table-state";
import type { TicketResponse } from "@/types/api";
import {
  AGENT_TICKET_FILTER_KEYS,
  countQueueTabTickets,
  filterAgentTickets,
  parseQueueTab,
  QUEUE_TABS,
  queueTabStatus,
  sortAgentTickets,
  type AgentTicketFilters,
} from "../filters";

const QUEUE_TABLE_DEFAULTS = {
  page: 1,
  size: 10,
  sortBy: "slaDueAt",
  direction: "ASC" as const,
  filterKeys: [...AGENT_TICKET_FILTER_KEYS, "tab"],
};

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function AgentQueueView() {
  const table = useTableState(QUEUE_TABLE_DEFAULTS);
  const filters = table.filters as AgentTicketFilters & { tab?: string };
  const tab = parseQueueTab(filters.tab);

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "assigned-to-me"],
    queryFn: getMyAssignedTickets,
  });

  const allTickets = ticketsQuery.data ?? [];
  const counts = countQueueTabTickets(allTickets);
  const tabStatus = queueTabStatus(tab);
  const tabbed = allTickets.filter((ticket) => ticket.status === tabStatus);
  const filtered = filterAgentTickets(tabbed, filters);
  const sorted = sortAgentTickets(filtered, table.sortBy, table.direction);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, table.size)));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = sorted.slice(
    (currentPage - 1) * table.size,
    currentPage * table.size,
  );

  const activeFilters: ActiveFilter[] = [];
  for (const key of AGENT_TICKET_FILTER_KEYS) {
    const raw = filters[key];
    if (!raw) continue;
    let label: string = key;
    let display: string = raw;
    if (key === "ticketNumber") label = "Ticket number";
    else if (key === "keyword") label = "Keyword";
    else if (key === "status") label = "Status";
    else if (key === "priority") {
      label = "Priority";
      display = TICKET_PRIORITY_META[raw as TicketPriority]?.label ?? raw;
    } else if (key === "categoryId") label = "Category";
    else if (key === "slaStatus") label = "SLA status";
    else if (key === "createdFrom") label = "Created from";
    else if (key === "createdTo") label = "Created to";
    activeFilters.push({ key, label, value: display });
  }

  const detailHref = (ticket: TicketResponse) =>
    `/agent/my-tickets?ticket=${ticket.id}`;

  const hasError = ticketsQuery.isError;
  const isLoading = ticketsQuery.isPending;

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Ticket Queue
          </h1>
          <p className="text-sm text-muted-foreground">
            Workflow queues ordered by SLA urgency.
          </p>
        </div>
      </header>

      {hasError ? (
        <ErrorState
          title="Could not load the ticket queue"
          description={errorMessage(ticketsQuery.error)}
          onRetry={() => void ticketsQuery.refetch()}
        />
      ) : isLoading ? (
        <LoadingState label="Loading ticket queue" rows={6} />
      ) : (
        <>
          <Tabs
            value={tab}
            onValueChange={(value) => table.setFilter("tab", value)}
          >
            <TabsList aria-label="Queue tabs" className="flex-wrap">
              {QUEUE_TABS.map((entry) => (
                <TabsTrigger key={entry.id} value={entry.id}>
                  {entry.label} ({counts[entry.id]})
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value={tab} className="space-y-4">
              <FilterPanel
                defaultOpen
                activeFilters={activeFilters}
                onRemoveFilter={(key) => table.setFilter(key, null)}
                onClearAll={table.clearFilters}
              >
                <div className="min-w-0 space-y-2 sm:max-w-xs">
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
              </FilterPanel>

              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>Queue Tickets</CardTitle>
                </CardHeader>
                <CardContent className="min-w-0 space-y-4">
                  <TicketTable
                    data={pageRows}
                    caption="Queue tickets"
                    detailHref={detailHref}
                    sort={{
                      sortBy: table.sortBy,
                      direction: table.direction,
                    }}
                    onSortChange={table.setSort}
                    empty={
                      <EmptyState
                        title="No tickets in this queue"
                        description="Tickets in this workflow state will appear here."
                      />
                    }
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
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
