"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toApiError } from "@/lib/api-error";
import type { AppRole } from "@/lib/permissions";
import { getNotifications, getUnreadNotificationCount } from "../api";
import { notificationKeys, useNotificationActions } from "../use-notification-actions";
import { NotificationItem } from "./notification-item";

export const NOTIFICATION_UNREAD_REFETCH_INTERVAL = 30_000;

interface NotificationBellProps {
  role: AppRole;
  /** Used only until the first unread-count response arrives. */
  fallbackUnreadCount?: number;
}

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function NotificationBell({
  role,
  fallbackUnreadCount = 0,
}: NotificationBellProps) {
  const recentQuery = useQuery({
    queryKey: notificationKeys.recent,
    queryFn: () => getNotifications({ page: 0, size: 5 }),
  });
  const unreadCountQuery = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: getUnreadNotificationCount,
    refetchInterval: NOTIFICATION_UNREAD_REFETCH_INTERVAL,
  });
  const { markReadMutation } = useNotificationActions();

  const unreadCount = unreadCountQuery.data ?? fallbackUnreadCount;
  const items = (recentQuery.data?.content ?? []).slice(0, 5);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} unread`
                : "Notifications"
            }
            className="relative text-muted-foreground"
          />
        }
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            data-testid="notification-count"
            className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] leading-4 font-semibold text-white"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        role="dialog"
        aria-label="Notifications"
        align="end"
        className="w-[min(24rem,calc(100vw-1rem))] p-0"
      >
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-sm font-semibold">Notifications</h2>
          <span className="text-xs text-muted-foreground">
            {unreadCount} unread
          </span>
        </div>

        {recentQuery.isPending ? (
          <div className="p-3">
            <LoadingState label="Loading recent notifications" rows={3} />
          </div>
        ) : recentQuery.isError ? (
          <div className="p-3">
            <ErrorState
              title="Could not load notifications"
              description={errorMessage(recentQuery.error)}
              onRetry={() => void recentQuery.refetch()}
            />
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            No notifications yet
          </p>
        ) : (
          <ul aria-label="Recent notifications">
            {items.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                role={role}
                compact
                onMarkRead={(item) => markReadMutation.mutate(item)}
                isMarkingRead={
                  markReadMutation.isPending &&
                  markReadMutation.variables?.id === notification.id
                }
              />
            ))}
          </ul>
        )}

        <Link
          href="/notifications"
          className="block border-t px-3 py-2 text-center text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          View all notifications
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
