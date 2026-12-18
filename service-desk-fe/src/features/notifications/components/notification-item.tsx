"use client";

import Link from "next/link";
import {
  CirclePlus,
  Clock,
  MessageSquare,
  RefreshCw,
  ShieldX,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppRole } from "@/lib/permissions";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NotificationResponse, NotificationType } from "@/types/api";
import {
  getNotificationTicketHref,
  getNotificationTypeLabel,
} from "../model";

const TYPE_ICONS: Record<NotificationType, LucideIcon> = {
  TICKET_CREATED: CirclePlus,
  TICKET_ASSIGNED: UserPlus,
  STATUS_CHANGED: RefreshCw,
  COMMENT_ADDED: MessageSquare,
  SLA_WARNING: Clock,
  SLA_BREACHED: ShieldX,
};

interface NotificationItemProps {
  notification: NotificationResponse;
  role: AppRole;
  compact?: boolean;
  onMarkRead?: (notification: NotificationResponse) => void;
  isMarkingRead?: boolean;
}

export function NotificationItem({
  notification,
  role,
  compact = false,
  onMarkRead,
  isMarkingRead = false,
}: NotificationItemProps) {
  const Icon = TYPE_ICONS[notification.type];
  const ticketHref = getNotificationTicketHref(role, notification.ticketId);

  return (
    <li
      className={cn(
        "flex min-w-0 items-start gap-3 border-b last:border-b-0",
        compact ? "px-3 py-2.5" : "px-4 py-4",
        !notification.isRead && "border-l-2 border-l-primary",
      )}
    >
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h3 className="min-w-0 text-sm font-medium break-words">
            {notification.title}
          </h3>
          <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            {!notification.isRead ? (
              <span
                role="img"
                aria-label="Unread notification"
                className="size-2 rounded-full bg-primary"
              />
            ) : null}
            <span>{notification.isRead ? "Read" : "Unread"}</span>
          </div>
        </div>

        <p className="text-sm break-words text-muted-foreground">
          {notification.message}
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{getNotificationTypeLabel(notification.type)}</span>
          {notification.ticketNumber ? (
            <span className="font-mono">{notification.ticketNumber}</span>
          ) : null}
          <time dateTime={notification.createdAt}>
            {formatRelativeTime(notification.createdAt)}
          </time>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {ticketHref ? (
            <Link
              href={ticketHref}
              aria-label={`Open ticket ${notification.ticketNumber ?? notification.ticketId}`}
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open ticket
            </Link>
          ) : null}
          {!notification.isRead && onMarkRead ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={`Mark "${notification.title}" as read`}
              disabled={isMarkingRead}
              onClick={() => onMarkRead(notification)}
            >
              Mark as read
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
