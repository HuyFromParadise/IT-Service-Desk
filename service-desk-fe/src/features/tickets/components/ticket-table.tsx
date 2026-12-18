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
}

/**
 * Shared ticket column set for the agent workspace screens (AGT-02 list and
 * AGT-04 queue) so both tables stay visually and behaviorally identical.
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
}: TicketTableProps) {
  const columns = React.useMemo(() => {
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
        sortable: true,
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

    base.push(
      {
        id: "createdAt",
        header: "Created At",
        cell: (ticket) => formatDate(ticket.createdAt),
      },
      {
        id: "slaDueAt",
        header: "SLA Deadline",
        sortable: true,
        cell: (ticket) =>
          ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—",
      },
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
    );

    return base;
  }, [detailHref, showCreatedBy]);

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
