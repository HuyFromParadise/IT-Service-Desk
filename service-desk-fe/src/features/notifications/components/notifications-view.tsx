"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { toApiError } from "@/lib/api-error";
import type { AppRole } from "@/lib/permissions";
import type { NotificationResponse } from "@/types/api";
import { getNotifications, getUnreadNotificationCount } from "../api";
import { useNotificationActions, notificationKeys } from "../use-notification-actions";
import { NotificationItem } from "./notification-item";

type NotificationTab = "all" | "unread";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

export function NotificationsView({ role }: { role: AppRole }) {
  const [tab, setTab] = React.useState<NotificationTab>("all");
  const notificationsQuery = useQuery({
    queryKey: notificationKeys.list,
    queryFn: () => getNotifications({ page: 0, size: 100 }),
  });
  const unreadCountQuery = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: getUnreadNotificationCount,
  });
  const { markReadMutation, markAllReadMutation } = useNotificationActions();

  const items = notificationsQuery.data?.content ?? [];
  const derivedUnread = items.filter((item) => !item.isRead).length;
  const unreadCount = unreadCountQuery.data ?? derivedUnread;
  const visibleItems =
    tab === "unread" ? items.filter((item) => !item.isRead) : items;

  const renderList = (notifications: NotificationResponse[]) => {
    if (notifications.length === 0) {
      return (
        <EmptyState
          title={tab === "unread" ? "No unread notifications" : "No notifications yet"}
          description={
            tab === "unread"
              ? "You are all caught up."
              : "Ticket updates and agent replies will appear here."
          }
        />
      );
    }

    return (
      <ul
        aria-label="Notifications"
        className="divide-y divide-border rounded-xl border bg-card"
      >
        {notifications.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            role={role}
            onMarkRead={(item) => markReadMutation.mutate(item)}
            isMarkingRead={
              markReadMutation.isPending &&
              markReadMutation.variables?.id === notification.id
            }
          />
        ))}
      </ul>
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Ticket updates, agent replies and SLA alerts.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            {unreadCount} unread
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unreadCount === 0 || markAllReadMutation.isPending}
            onClick={() => markAllReadMutation.mutate()}
          >
            <CheckCheck aria-hidden="true" />
            Mark all as read
          </Button>
        </div>
      </header>

      {notificationsQuery.isPending ? (
        <LoadingState label="Loading notifications" rows={6} />
      ) : notificationsQuery.isError ? (
        <ErrorState
          title="Could not load notifications"
          description={errorMessage(notificationsQuery.error)}
          onRetry={() => void notificationsQuery.refetch()}
        />
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as NotificationTab)}
        >
          <TabsList aria-label="Notification filters">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="unread">Unread</TabsTrigger>
          </TabsList>
          <TabsContent value={tab}>{renderList(visibleItems)}</TabsContent>
        </Tabs>
      )}
    </div>
  );
}
