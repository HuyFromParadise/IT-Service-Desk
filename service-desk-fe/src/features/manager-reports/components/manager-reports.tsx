"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Download,
  Loader,
  ShieldCheck,
  Sparkles,
  Tickets,
  TriangleExclamationPoint,
  UserMinus,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  LoadingState,
  StatCard,
  type DataTableColumn,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
} from "@/constants/ticket";
import { toApiError } from "@/lib/api-error";
import {
  buildReport,
  buildReportCategoryOptions,
  buildReportCsv,
  EMPTY_REPORT_FILTERS,
  filterReportTickets,
  hasActiveReportFilters,
  REPORT_TYPES,
  type ReportChart,
  type ReportFilters,
  type ReportRow,
  type ReportType,
} from "../model";
import { useReportData } from "./use-report-data";

const NATIVE_SELECT_CLASS =
  "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "#9ca3af",
  MEDIUM: "#3b82f6",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const KPI_ICONS: Record<string, LucideIcon> = {
  total: Tickets,
  active: Loader,
  resolved: CircleCheck,
  unassigned: UserMinus,
  critical: TriangleExclamationPoint,
  high: TriangleExclamationPoint,
  avgResolution: Clock,
  withinSla: ShieldCheck,
  breached: TriangleExclamationPoint,
  overdue: TriangleExclamationPoint,
  agents: Users,
  responseRate: ShieldCheck,
  resolutionRate: ShieldCheck,
  responseBreaches: CircleAlert,
  resolutionBreaches: CircleAlert,
};

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function ReportChartBody({ chart }: { chart: ReportChart }) {
  if (chart.data.length === 0) {
    return (
      <EmptyState
        title="No chart data for this selection"
        description="Adjust the date range or filters to see results."
      />
    );
  }

  return (
    <div role="img" aria-label={chart.ariaLabel} className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {chart.kind === "line" ? (
          <LineChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey={chart.xKey} fontSize={12} />
            <YAxis allowDecimals={false} fontSize={12} width={32} />
            <Tooltip />
            {chart.series.map((series) => (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
              />
            ))}
          </LineChart>
        ) : chart.kind === "bar" ? (
          <BarChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey={chart.xKey} fontSize={12} />
            <YAxis allowDecimals={false} fontSize={12} width={32} />
            <Tooltip />
            {chart.series.length > 1 ? <Legend /> : null}
            {chart.series.map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.label}
                fill={series.color}
              />
            ))}
          </BarChart>
        ) : (
          <PieChart>
            <Pie
              data={chart.data}
              dataKey={chart.series[0]?.key ?? "count"}
              nameKey={chart.xKey}
              innerRadius={50}
              outerRadius={90}
            >
              {chart.data.map((row, index) => (
                <Cell
                  key={`${String(row[chart.xKey] ?? index)}-${index}`}
                  fill={
                    PRIORITY_COLORS[String(row.priority ?? "")] ??
                    chart.series[0]?.color ??
                    "#3b82f6"
                  }
                />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function ManagerReports() {
  const {
    departmentId,
    isPending,
    isError,
    error,
    refetch,
    agents,
    tickets,
    statusCounts,
    agentPerformance,
    slaCompliance,
  } = useReportData();

  const [reportType, setReportType] = React.useState<ReportType>("volume");
  const [filters, setFilters] = React.useState<ReportFilters>(
    EMPTY_REPORT_FILTERS,
  );

  const updateFilter = (key: keyof ReportFilters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
  };

  const categoryOptions = React.useMemo(
    () => buildReportCategoryOptions(tickets),
    [tickets],
  );

  const filteredTickets = React.useMemo(
    () => filterReportTickets(tickets, filters),
    [tickets, filters],
  );

  const view = React.useMemo(
    () =>
      buildReport({
        type: reportType,
        tickets: filteredTickets,
        roster: agents,
        range: { from: filters.from, to: filters.to },
        filters,
        snapshot: {
          statusCounts,
          agentPerformance,
          slaCompliance,
        },
      }),
    [
      reportType,
      filteredTickets,
      agents,
      filters,
      statusCounts,
      agentPerformance,
      slaCompliance,
    ],
  );

  const hasFilters = hasActiveReportFilters(filters);

  const tableColumns: readonly DataTableColumn<ReportRow>[] =
    view.table.columns.map((column) => ({
      id: column.key,
      header: column.label,
      cellClassName:
        column.align === "right" ? "text-right tabular-nums" : undefined,
      cell: (row) => String(row[column.key] ?? "—"),
    }));

  const handleExport = () => {
    try {
      const agentLabel =
        filters.agentId === "unassigned"
          ? "Unassigned"
          : (agents.find((agent) => String(agent.id) === filters.agentId)
              ?.fullName ?? filters.agentId);
      const categoryLabel =
        categoryOptions.find((option) => option.value === filters.categoryId)
          ?.label ?? filters.categoryId;
      const csv = buildReportCsv(view, filters, {
        agent: agentLabel,
        category: categoryLabel,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Report exported");
    } catch {
      toast.error("Could not export report");
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Department Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Explore ticket volume, resolution, agent performance, SLA
            compliance and priority distribution for your department.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleExport}
          disabled={isPending || isError || departmentId === null}
        >
          <Download aria-hidden="true" />
          Export CSV
        </Button>
      </header>

      {isError ? (
        <ErrorState
          title="Could not load department reports"
          description={errorMessage(error)}
          onRetry={refetch}
        />
      ) : isPending ? (
        <LoadingState label="Loading department reports" rows={6} />
      ) : departmentId === null ? (
        <EmptyState
          title="No department assigned"
          description="Managers need a department assignment to view department reports."
        />
      ) : (
        <>
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Report Filters</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="report-type-filter">Report type</Label>
                <select
                  id="report-type-filter"
                  value={reportType}
                  onChange={(event) =>
                    setReportType(event.target.value as ReportType)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  {REPORT_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <DateRangePicker
                  from={filters.from}
                  to={filters.to}
                  onChange={(range) => {
                    setFilters((previous) => ({
                      ...previous,
                      from: range.from,
                      to: range.to,
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-agent-filter">Agent</Label>
                <select
                  id="report-agent-filter"
                  value={filters.agentId}
                  onChange={(event) =>
                    updateFilter("agentId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All agents</option>
                  <option value="unassigned">Unassigned</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={String(agent.id)}>
                      {agent.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-category-filter">Category</Label>
                <select
                  id="report-category-filter"
                  value={filters.categoryId}
                  onChange={(event) =>
                    updateFilter("categoryId", event.target.value)
                  }
                  className={NATIVE_SELECT_CLASS}
                >
                  <option value="">All categories</option>
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-priority-filter">Priority</Label>
                <select
                  id="report-priority-filter"
                  value={filters.priority}
                  onChange={(event) =>
                    updateFilter("priority", event.target.value)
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

              {hasFilters ? (
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFilters(EMPTY_REPORT_FILTERS)}
                  >
                    Clear filters
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {view.title}
            </h2>
            <p className="text-sm text-muted-foreground">{view.description}</p>
            {hasFilters ? (
              <p className="text-xs text-muted-foreground">
                {
                  "Filtered report derived from your department's tickets. Date, agent, category and priority filters are applied client-side."
                }
              </p>
            ) : null}
            {reportType === "sla-compliance" && hasFilters ? (
              <p className="text-xs text-muted-foreground">
                {
                  "Response SLA metrics are department-wide only; ticket records do not expose first-response timestamps."
                }
              </p>
            ) : null}
          </div>

          <section role="region" aria-label="Report KPIs">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {view.kpis.map((kpi) => (
                <StatCard
                  key={`${view.type}-${kpi.key}`}
                  title={kpi.label}
                  value={kpi.value}
                  icon={KPI_ICONS[kpi.key] ?? Sparkles}
                />
              ))}
            </div>
          </section>

          <Card role="region" aria-label="Report chart" className="min-w-0">
            <CardHeader>
              <CardTitle>Visualization</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <ReportChartBody chart={view.chart} />
            </CardContent>
          </Card>

          <Card role="region" aria-label="Detailed data" className="min-w-0">
            <CardHeader>
              <CardTitle>Detailed Data</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <DataTable
                columns={tableColumns}
                data={view.table.rows}
                getRowId={(row) =>
                  String(
                    row.agentId ??
                      row[view.table.columns[0]?.key ?? "id"] ??
                      "row",
                  )
                }
                caption={view.table.caption}
                mobileTitle={(row) => (
                  <span className="font-medium">
                    {String(row[view.table.columns[0]?.key ?? "id"] ?? "—")}
                  </span>
                )}
                empty={
                  <EmptyState
                    title="No rows for this report"
                    description="Adjust the date range or filters to see results."
                  />
                }
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
