"use client";

import * as React from "react";
import Link from "next/link";
import {
  DataTable,
  PriorityBadge,
  SlaBadge,
  StatusBadge,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/shared";
import { formatDate } from "@/lib/format";
import type { TicketResponse } from "@/types/api";

interface TicketTableProps {
  data: readonly TicketResponse[];
  caption: string;
  detailHref: (ticket: TicketResponse) => string;
  sort?: DataTableSort;
  onSortChange?: (columnId: string) => void;
  rowActions?: (ticket: TicketResponse) => React.ReactNode;
  actionsHeader?: string;
  empty?: React.ReactNode;
  loading?: boolean;
  /** AGT-02 shows the requester; the queue does not. */
  showCreatedBy?: boolean;
  /** MGR-02 shows the assigned agent, falling back to "Unassigned". */
  showAssignedAgent?: boolean;
  /** MGR-02 shows Updated At and uses the manager column order. */
  showUpdatedAt?: boolean;
  /** The manager table omits the raw SLA deadline column. */
  showSlaDeadline?: boolean;
  /** Columns rendered as sortable header buttons. */
  sortableColumns?: readonly string[];
}

const DEFAULT_SORTABLE_COLUMNS = ["priority", "slaDueAt"] as const;

/**
 * Shared ticket column set for the agent and manager workspaces so tables
 * stay visually and behaviorally consistent while each role opts into the
 * columns it needs.
 */
export function TicketTable({
  data,
  caption,
  detailHref,
  sort,
  onSortChange,
  rowActions,
  actionsHeader = "Actions",
  empty,
  loading = false,
  showCreatedBy = false,
  showAssignedAgent = false,
  showUpdatedAt = false,
  showSlaDeadline = true,
  sortableColumns = DEFAULT_SORTABLE_COLUMNS,
}: TicketTableProps) {
  const columns = React.useMemo(() => {
    const sortableSet = new Set(sortableColumns);
    const base: DataTableColumn<TicketResponse>[] = [
      {
        id: "ticketNumber",
        header: "Ticket Number",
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
        id: "priority",
        header: "Priority",
        sortable: sortableSet.has("priority"),
        cell: (ticket) => (
          <PriorityBadge priority={ticket.priority} showIcon={false} />
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: (ticket) => <StatusBadge status={ticket.status} showIcon={false} />,
      },
    ];

    if (showCreatedBy) {
      base.push({
        id: "createdByName",
        header: "Created By",
        cell: (ticket) => ticket.createdByName ?? "—",
      });
    }

    if (showAssignedAgent) {
      base.push({
        id: "assignedToName",
        header: "Assigned Agent",
        cell: (ticket) =>
          ticket.assignedToName ? (
            ticket.assignedToName
          ) : (
            <span className="text-muted-foreground">Unassigned</span>
          ),
      });
    }

    if (showUpdatedAt) {
      base.push(
        {
          id: "slaStatus",
          header: "SLA Status",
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
          sortable: sortableSet.has("createdAt"),
          cell: (ticket) => formatDate(ticket.createdAt),
        },
        {
          id: "updatedAt",
          header: "Updated At",
          sortable: sortableSet.has("updatedAt"),
          cell: (ticket) => formatDate(ticket.updatedAt),
        },
      );
    } else {
      base.push({
        id: "createdAt",
        header: "Created At",
        sortable: sortableSet.has("createdAt"),
        cell: (ticket) => formatDate(ticket.createdAt),
      });

      if (showSlaDeadline) {
        base.push({
          id: "slaDueAt",
          header: "SLA Deadline",
          sortable: sortableSet.has("slaDueAt"),
          cell: (ticket) =>
            ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
        });
      }

      base.push({
        id: "slaStatus",
        header: "SLA Status",
        cell: (ticket) =>
          ticket.slaStatus ? (
            <SlaBadge status={ticket.slaStatus} showIcon={false} />
          ) : (
            "—"
          ),
      });
    }

    return base;
  }, [
    detailHref,
    showAssignedAgent,
    showCreatedBy,
    showSlaDeadline,
    showUpdatedAt,
    sortableColumns,
  ]);

  return (
    <DataTable
      columns={columns}
      data={data}
      getRowId={(ticket) => String(ticket.id)}
      caption={caption}
      loading={loading}
      empty={empty}
      sort={sort}
      onSortChange={onSortChange}
      rowActions={rowActions}
      actionsHeader={actionsHeader}
      mobileTitle={(ticket) => (
        <span className="font-medium">
          {ticket.ticketNumber} — {ticket.title}
        </span>
      )}
    />
  );
}
