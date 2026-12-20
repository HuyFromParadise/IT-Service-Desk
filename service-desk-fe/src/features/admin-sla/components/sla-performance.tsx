"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CircleCheck,
  CircleX,
  Clock,
  Percent,
  ShieldCheck,
  ShieldX,
  Ticket,
} from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  Pagination,
  PriorityBadge,
  SlaBadge,
  StatCard,
  type DataTableColumn,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  SLA_STATUS_VALUES,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type SlaStatusValue,
  type TicketPriority,
} from "@/constants/ticket";
import { getAdminTickets } from "@/features/admin-dashboard/api";
import { getSlaComplianceReport } from "@/features/manager-reports/api";
import { useTableState } from "@/hooks/use-table-state";
import { toApiError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import type { TicketResponse } from "@/types/api";
import {
  EMPTY_SLA_PERFORMANCE_FILTERS,
  buildSlaBreachTrend,
  buildSlaDepartmentCompliance,
  buildSlaPriorityCompliance,
  filterSlaPerformanceTickets,
  sortSlaPerformanceTickets,
  type SlaPerformanceFilters,
} from "../model";
import { FilterSearchInput } from "./filter-search-input";

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const PERFORMANCE_FILTER_KEYS = [
  "search",
  "priority",
  "departmentId",
  "slaStatus",
] as const;

const TABLE_DEFAULTS = {
  size: 10,
  sortBy: "priority",
  direction: "ASC" as const,
  filterKeys: PERFORMANCE_FILTER_KEYS,
};

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function rateLabel(rate: number | null): string {
  return rate === null ? "No data" : `${rate}%`;
}

function hasFilters(filters: SlaPerformanceFilters): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.priority !== "" ||
    filters.departmentId !== "" ||
    filters.slaStatus !== ""
  );
}

export function SlaPerformance() {
  const table = useTableState(TABLE_DEFAULTS);

  const filters: SlaPerformanceFilters = React.useMemo(() => {
    const priority = table.filters.priority ?? "";
    const departmentId = table.filters.departmentId ?? "";
    const slaStatus = table.filters.slaStatus ?? "";
    return {
      search: table.filters.search ?? EMPTY_SLA_PERFORMANCE_FILTERS.search,
      priority: (TICKET_PRIORITIES as readonly string[]).includes(priority)
        ? (priority as TicketPriority)
        : "",
      departmentId: /^(none|\d+)$/.test(departmentId) ? departmentId : "",
      slaStatus:
        (SLA_STATUS_VALUES as readonly string[]).includes(slaStatus) &&
        slaStatus !== "N/A"
          ? (slaStatus as SlaStatusValue)
          : "",
    };
  }, [table.filters]);

  const ticketsQuery = useQuery({
    queryKey: ["tickets", "admin", "all"],
    queryFn: ({ signal }) => getAdminTickets({ signal }),
  });
  const complianceQuery = useQuery({
    queryKey: ["reports", "sla-compliance", null],
    queryFn: () => getSlaComplianceReport(null),
  });

  const tickets = React.useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  );
  const tracked = React.useMemo(
    () => filterSlaPerformanceTickets(tickets, EMPTY_SLA_PERFORMANCE_FILTERS),
    [tickets],
  );
  const filtered = React.useMemo(
    () => filterSlaPerformanceTickets(tickets, filters),
    [tickets, filters],
  );
  const sorted = React.useMemo(
    () => sortSlaPerformanceTickets(filtered, "priority", "ASC"),
    [filtered],
  );

  const priorityRows = React.useMemo(
    () => buildSlaPriorityCompliance(tickets),
    [tickets],
  );
  const departmentRows = React.useMemo(
    () => buildSlaDepartmentCompliance(tickets),
    [tickets],
  );
  const breachTrend = React.useMemo(
    () => buildSlaBreachTrend(tickets),
    [tickets],
  );

  const compliance = complianceQuery.data;
  const met = tracked.filter((ticket) => ticket.slaStatus === "MET").length;
  const breached = tracked.filter(
    (ticket) => ticket.slaStatus === "BREACHED",
  ).length;
  const evaluated = met + breached;
  const derivedResolutionRate =
    evaluated === 0 ? null : Math.round((met / evaluated) * 1000) / 10;

  const totalRecords = compliance?.totalTrackedTickets ?? tracked.length;
  const responseRate = compliance?.responseComplianceRate ?? null;
  const resolutionRate =
    compliance?.resolutionComplianceRate ?? derivedResolutionRate;

  const departments = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const ticket of tickets) {
      const key = ticket.departmentId === null ? "none" : String(ticket.departmentId);
      if (!map.has(key)) {
        map.set(
          key,
          ticket.departmentId === null
            ? "Unassigned department"
            : ticket.departmentName ?? `Department #${ticket.departmentId}`,
        );
      }
    }
    return [...map.entries()].sort((left, right) => {
      if (left[0] === "none") return 1;
      if (right[0] === "none") return -1;
      return left[1].localeCompare(right[1], undefined, { sensitivity: "base" });
    });
  }, [tickets]);

  const clearFilters = table.clearFilters;

  const totalPages = Math.max(1, Math.ceil(sorted.length / table.size));
  const safePage = Math.min(table.page, totalPages);
  const paged = sorted.slice(
    (safePage - 1) * table.size,
    safePage * table.size,
  );

  const isLoading = ticketsQuery.isPending || complianceQuery.isPending;
  const filtersActive = hasFilters(filters);

  const retry = () => {
    void ticketsQuery.refetch();
    void complianceQuery.refetch();
  };

  const columns: readonly DataTableColumn<TicketResponse>[] = [
    {
      id: "ticketNumber",
      header: "Ticket Number",
      cell: (ticket) => (
        <Link
          href={`/admin/tickets?ticket=${ticket.id}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {ticket.ticketNumber}
        </Link>
      ),
    },
    {
      id: "priority",
      header: "Priority",
      cell: (ticket) => (
        <PriorityBadge priority={ticket.priority} showIcon={false} />
      ),
    },
    {
      id: "departmentName",
      header: "Department",
      cell: (ticket) => ticket.departmentName ?? "Unassigned",
    },
    {
      id: "assignedToName",
      header: "Agent",
      cell: (ticket) => ticket.assignedToName ?? "Unassigned",
    },
    {
      id: "responseDeadline",
      header: "Response Deadline",
      cell: () => (
        <span title="Not provided by the tickets API">
          —<span className="sr-only"> (not provided by the tickets API)</span>
        </span>
      ),
    },
    {
      id: "resolutionDeadline",
      header: "Resolution Deadline",
      cell: (ticket) => (ticket.slaDueAt ? formatDateTime(ticket.slaDueAt) : "—"),
    },
    {
      id: "slaStatus",
      header: "SLA Status",
      cell: (ticket) => (
        <SlaBadge status={(ticket.slaStatus ?? "N/A") as SlaStatusValue} />
      ),
    },
  ];

  if (ticketsQuery.isError) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="sr-only">SLA Performance</h1>
        <ErrorState
          title="Could not load SLA performance"
          description={errorMessage(ticketsQuery.error)}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            SLA Performance
          </h1>
          <p className="text-sm text-muted-foreground">
            Track system-wide SLA compliance, priority and department trends,
            and breached tickets.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={retry}>
          <Clock aria-hidden="true" />
          Refresh
        </Button>
      </header>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        The compliance report endpoint returns aggregate response and resolution
        rates only. Priority and department breakdowns, breach trends and the
        ticket table are derived from the admin ticket list, so they can differ
        from the report when ticket SLA states change between requests. The
        tickets API does not expose a first-response deadline, so response
        deadlines are unavailable per ticket.
      </p>

      {complianceQuery.isError ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>
            Compliance report unavailable
            {errorMessage(complianceQuery.error)
              ? `: ${errorMessage(complianceQuery.error)}`
              : "."}{" "}
            Response compliance cannot be derived from tickets; resolution
            compliance falls back to tracked ticket outcomes.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void complianceQuery.refetch()}
          >
            Retry report
          </Button>
        </div>
      ) : null}

      <section aria-label="SLA performance summary">
        <h2 className="sr-only">SLA performance summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            title="Total SLA Records"
            value={totalRecords}
            icon={Ticket}
            loading={isLoading}
          />
          <StatCard
            title="SLA Met"
            value={met}
            icon={CircleCheck}
            loading={isLoading}
          />
          <StatCard
            title="SLA Breached"
            value={breached}
            icon={CircleX}
            loading={isLoading}
          />
          <StatCard
            title="Response SLA Compliance"
            value={responseRate === null ? "—" : `${responseRate}%`}
            icon={Percent}
            loading={isLoading}
          />
          <StatCard
            title="Resolution SLA Compliance"
            value={resolutionRate === null ? "—" : `${resolutionRate}%`}
            icon={ShieldCheck}
            loading={isLoading}
          />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader>
            <h2 className="font-heading text-base leading-snug font-medium">
              Compliance by Priority
            </h2>
          </CardHeader>
          <CardContent className="space-y-3">
            <div
              role="img"
              aria-label="Bar chart of SLA compliance by priority"
              className="h-56 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={priorityRows.map((row) => ({
                    ...row,
                    rate: row.complianceRate ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} width={28} />
                  <Tooltip />
                  <Bar dataKey="rate" name="Compliance %" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>SLA compliance by priority data</caption>
              <thead>
                <tr>
                  <th scope="col">Priority</th>
                  <th scope="col">Met</th>
                  <th scope="col">Breached</th>
                  <th scope="col">Compliance</th>
                </tr>
              </thead>
              <tbody>
                {priorityRows.map((row) => (
                  <tr key={row.priority}>
                    <td>{row.label}</td>
                    <td>{row.met}</td>
                    <td>{row.breached}</td>
                    <td>{rateLabel(row.complianceRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <h2 className="font-heading text-base leading-snug font-medium">
              Compliance by Department
            </h2>
          </CardHeader>
          <CardContent className="space-y-3">
            {departmentRows.length === 0 ? (
              <EmptyState
                icon={ShieldX}
                title="No department data"
                description="No tracked SLA tickets are available yet."
              />
            ) : (
              <>
                <div
                  role="img"
                  aria-label="Bar chart of SLA compliance by department"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={departmentRows.map((row) => ({
                        ...row,
                        rate: row.complianceRate ?? 0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" fontSize={12} />
                      <YAxis domain={[0, 100]} fontSize={12} width={28} />
                      <Tooltip />
                      <Bar dataKey="rate" name="Compliance %" fill="#22c55e" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>SLA compliance by department data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Department</th>
                      <th scope="col">Met</th>
                      <th scope="col">Breached</th>
                      <th scope="col">Compliance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departmentRows.map((row) => (
                      <tr key={row.key}>
                        <td>{row.name}</td>
                        <td>{row.met}</td>
                        <td>{row.breached}</td>
                        <td>{rateLabel(row.complianceRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <h2 className="font-heading text-base leading-snug font-medium">
              Breaches over Time
            </h2>
          </CardHeader>
          <CardContent className="space-y-3">
            {breachTrend.length === 0 ? (
              <EmptyState
                icon={ShieldX}
                title="No breaches in this dataset"
                description="Breached tickets grouped by SLA deadline month appear here."
              />
            ) : (
              <>
                <div
                  role="img"
                  aria-label="Line chart of SLA breaches over time"
                  className="h-56 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={breachTrend}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} width={28} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="breaches"
                        name="Breaches"
                        stroke="#ef4444"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>SLA breaches over time data</caption>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">Breaches</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breachTrend.map((point) => (
                      <tr key={point.key}>
                        <td>{point.label}</td>
                        <td>{point.breaches}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <FilterSearchInput
          label="Search SLA tickets"
          value={filters.search}
          placeholder="Search by ticket number, subject, agent or department"
          onCommit={(search) => table.setFilter("search", search)}
        />

        <FilterPanel
          defaultOpen
          activeFilters={[]}
          onClearAll={filtersActive ? clearFilters : undefined}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="sla-performance-priority">Priority</Label>
              <select
                id="sla-performance-priority"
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
              <Label htmlFor="sla-performance-department">Department</Label>
              <select
                id="sla-performance-department"
                value={filters.departmentId}
                onChange={(event) =>
                  table.setFilter("departmentId", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All departments</option>
                {departments.map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sla-performance-status">SLA Status</Label>
              <select
                id="sla-performance-status"
                value={filters.slaStatus}
                onChange={(event) =>
                  table.setFilter("slaStatus", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">All SLA statuses</option>
                {SLA_STATUS_VALUES.filter((status) => status !== "N/A").map(
                  (status) => (
                    <option key={status} value={status}>
                      {status
                        .split("_")
                        .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
                        .join(" ")}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
          {filtersActive ? (
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            </div>
          ) : null}
        </FilterPanel>
      </div>

      <Card className="min-w-0">
        <CardContent className="min-w-0 space-y-3 pt-6">
          <DataTable
            columns={columns}
            data={paged}
            getRowId={(ticket) => String(ticket.id)}
            caption="SLA performance tickets"
            loading={isLoading}
            mobileTitle={(ticket) => (
              <span className="font-medium">{ticket.ticketNumber}</span>
            )}
            empty={
              <EmptyState
                icon={ShieldCheck}
                title={
                  tracked.length === 0
                    ? "No tracked SLA tickets"
                    : "No SLA tickets match your filters"
                }
                description={
                  tracked.length === 0
                    ? "Tickets appear here once they have an SLA deadline or a computed SLA status."
                    : "Adjust or clear the filters to see more tracked tickets."
                }
                action={
                  tracked.length > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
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
    </div>
  );
}
