"use client";

import * as React from "react";
import { notFound } from "next/navigation";
import { Clock, Ticket, Users } from "lucide-react";
import {
  CommentInput,
  ConfirmationDialog,
  DataTable,
  DateRangePicker,
  EmptyState,
  ErrorState,
  FileUploader,
  FilterPanel,
  LoadingState,
  Pagination,
  PriorityBadge,
  SearchInput,
  SlaBadge,
  StatCard,
  StatusBadge,
  UserAvatar,
  type ActiveFilter,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  SLA_STATUSES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type SlaStatus,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";

interface DemoTicket {
  id: string;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  sla: SlaStatus;
  assignee: string;
}

const TICKETS: DemoTicket[] = [
  {
    id: "SD-1042",
    title: "VPN disconnects every 10 minutes",
    status: "IN_PROGRESS",
    priority: "HIGH",
    sla: "AT_RISK",
    assignee: "Ada Lovelace",
  },
  {
    id: "SD-1043",
    title: "New starter laptop build",
    status: "OPEN",
    priority: "MEDIUM",
    sla: "ON_TRACK",
    assignee: "Grace Hopper",
  },
  {
    id: "SD-1044",
    title: "Printer queue stuck on floor 3",
    status: "WAITING_FOR_EMPLOYEE",
    priority: "LOW",
    sla: "BREACHED",
    assignee: "Alan Turing",
  },
  {
    id: "SD-1045",
    title: "Email account locked after password reset",
    status: "RESOLVED",
    priority: "CRITICAL",
    sla: "ON_TRACK",
    assignee: "Katherine Johnson",
  },
  {
    id: "SD-1046",
    title: "Shared drive permission request",
    status: "NEW",
    priority: "MEDIUM",
    sla: "ON_TRACK",
    assignee: "Unassigned",
  },
];

const COLUMNS: DataTableColumn<DemoTicket>[] = [
  {
    id: "id",
    header: "Ticket",
    cell: (ticket) => (
      <span className="font-medium tabular-nums">{ticket.id}</span>
    ),
  },
  { id: "title", header: "Title", sortable: true, cell: (t) => t.title },
  {
    id: "status",
    header: "Status",
    sortable: true,
    cell: (ticket) => <StatusBadge status={ticket.status} />,
  },
  {
    id: "priority",
    header: "Priority",
    cell: (ticket) => <PriorityBadge priority={ticket.priority} />,
  },
  {
    id: "sla",
    header: "SLA",
    cell: (ticket) => <SlaBadge status={ticket.sla} />,
  },
  {
    id: "assignee",
    header: "Assignee",
    hideOnMobile: true,
    cell: (ticket) => (
      <span className="flex items-center gap-1.5">
        <UserAvatar name={ticket.assignee} size="sm" decorative />
        {ticket.assignee}
      </span>
    ),
  },
];

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export default function ComponentGalleryPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const [search, setSearch] = React.useState("");
  const [filters, setFilters] = React.useState<ActiveFilter[]>([
    { key: "status", label: "Status", value: "Open" },
    { key: "priority", label: "Priority", value: "High" },
  ]);
  const [range, setRange] = React.useState({ from: "2026-12-01", to: "" });
  const [page, setPage] = React.useState(2);
  const [pageSize, setPageSize] = React.useState(10);
  const [sort, setSort] = React.useState<DataTableSort>({
    sortBy: "title",
    direction: "ASC",
  });
  const [tableMode, setTableMode] = React.useState<
    "data" | "loading" | "empty" | "error"
  >("data");
  const [dialogOpen, setDialogOpen] = React.useState(false);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <header className="space-y-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Development only
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Shared component gallery
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Every shared component rendered in its default, loading, empty,
          error and interactive states. This route is not linked from the app
          navigation.
        </p>
      </header>

      <Section
        title="Stat cards"
        description="Value, icon, trend and loading skeleton."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Open tickets"
            value={42}
            icon={Ticket}
            trend={{
              value: "+12%",
              label: "vs last week",
              direction: "up",
              positive: false,
            }}
          />
          <StatCard
            title="Resolved today"
            value={18}
            icon={Clock}
            trend={{
              value: "+4",
              label: "vs yesterday",
              direction: "up",
              positive: true,
            }}
          />
          <StatCard title="Agents online" value={7} icon={Users} />
          <StatCard title="Breached SLA" value={3} icon={Clock} loading />
        </div>
      </Section>

      <Section
        title="Badges and avatars"
        description="Every enum value carries text, icon and colour."
      >
        <div className="space-y-4 rounded-lg border p-4">
          <div className="flex flex-wrap gap-2">
            {TICKET_STATUSES.map((status) => (
              <StatusBadge key={status} status={status} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {TICKET_PRIORITIES.map((priority) => (
              <PriorityBadge key={priority} priority={priority} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {SLA_STATUSES.map((status) => (
              <SlaBadge key={status} status={status} />
            ))}
          </div>
          <div className="flex items-center gap-3 border-t pt-3">
            <UserAvatar name="Ada Lovelace" />
            <UserAvatar name="Cher" size="sm" />
            <UserAvatar name="" />
          </div>
        </div>
      </Section>

      <Section
        title="Search, filters and dates"
        description="Debounced search, collapsible filter panel with chips, and a date range."
      >
        <div className="space-y-3">
          <SearchInput
            label="Search tickets"
            value={search}
            onValueChange={setSearch}
            className="sm:max-w-md"
          />
          <p className="text-xs text-muted-foreground">
            Applied query: <span className="font-mono">{search || "—"}</span>
          </p>
          <FilterPanel
            defaultOpen
            activeFilters={filters}
            onRemoveFilter={(key) =>
              setFilters((current) =>
                current.filter((filter) => filter.key !== key),
              )
            }
            onClearAll={() => setFilters([])}
          >
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Department
                <select
                  aria-label="Department"
                  className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                  defaultValue="all"
                >
                  <option value="all">All departments</option>
                  <option value="it">IT</option>
                  <option value="finance">Finance</option>
                </select>
              </label>
              <DateRangePicker
                from={range.from}
                to={range.to}
                onChange={setRange}
              />
            </div>
          </FilterPanel>
        </div>
      </Section>

      <Section
        title="Data table"
        description="Desktop table with sticky header and sorting; cards on mobile."
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {(["data", "loading", "empty", "error"] as const).map((mode) => (
            <Button
              key={mode}
              type="button"
              size="sm"
              variant={tableMode === mode ? "default" : "outline"}
              onClick={() => setTableMode(mode)}
            >
              {mode}
            </Button>
          ))}
        </div>

        <DataTable
          caption="Tickets"
          columns={COLUMNS}
          data={tableMode === "data" ? TICKETS : []}
          getRowId={(ticket) => ticket.id}
          loading={tableMode === "loading"}
          rowsToLoad={3}
          error={
            tableMode === "error"
              ? "The server did not respond. Check your connection."
              : undefined
          }
          onRetry={() => setTableMode("data")}
          empty={
            <EmptyState
              title="No tickets match your filters"
              description="Clear the filters or widen the date range."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setTableMode("data")}
                >
                  Show sample data
                </Button>
              }
            />
          }
          sort={sort}
          onSortChange={(columnId) =>
            setSort((current) => ({
              sortBy: columnId,
              direction:
                current.sortBy === columnId && current.direction === "ASC"
                  ? "DESC"
                  : "ASC",
            }))
          }
          mobileTitle={(ticket) => `${ticket.id} · ${ticket.title}`}
          rowActions={(ticket) => (
            <Button type="button" variant="outline" size="xs">
              Open {ticket.id}
            </Button>
          )}
          stickyHeader
        />

        <Pagination
          page={page}
          pageSize={pageSize}
          total={137}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </Section>

      <Section
        title="States"
        description="Loading skeletons, empty messaging with an action, and retryable errors."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Loading</CardTitle>
            </CardHeader>
            <CardContent>
              <LoadingState label="Loading tickets" rows={3} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Empty</CardTitle>
            </CardHeader>
            <CardContent>
              <EmptyState
                title="No notifications"
                description="New activity will appear here."
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Error</CardTitle>
            </CardHeader>
            <CardContent>
              <ErrorState
                title="Could not load tickets"
                description="The request timed out."
                onRetry={() => undefined}
              />
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section
        title="Dialog, uploader and comments"
        description="Focus-trapped confirmation dialog, drag-and-drop uploader and comment composer."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Confirmation dialog</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Opens a destructive confirmation with Esc, focus trap and focus
                restore handled by the dialog primitive.
              </p>
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDialogOpen(true)}
              >
                Delete ticket
              </Button>
              <ConfirmationDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                title="Delete ticket?"
                description="This permanently removes the ticket and its history."
                confirmLabel="Delete"
                destructive
                onConfirm={() => setDialogOpen(false)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">File uploader</CardTitle>
            </CardHeader>
            <CardContent>
              <FileUploader
                accept={[".pdf", ".png", ".jpg", "text/plain"]}
                maxSizeMb={5}
                progress={{ "screenshot.png": 60 }}
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">Comment input</CardTitle>
            </CardHeader>
            <CardContent>
              <CommentInput
                onSubmit={async () => {
                  await new Promise((resolve) => setTimeout(resolve, 400));
                }}
                placeholder="Share an update with the requester…"
              />
            </CardContent>
          </Card>
        </div>
      </Section>
    </main>
  );
}
