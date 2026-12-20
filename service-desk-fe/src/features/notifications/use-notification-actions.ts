"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toApiError } from "@/lib/api-error";
import type { NotificationResponse, Page } from "@/types/api";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "./api";
import {
  getUnreadCountAfterMarkRead,
  markAllReadInPage,
  markReadInPage,
} from "./model";

export const notificationKeys = {
  list: ["notifications", "list"] as const,
  recent: ["notifications", "recent"] as const,
  unreadCount: ["notifications", "unread-count"] as const,
  localRead: ["notifications", "local-read"] as const,
  mutation: ["notifications", "mutation"] as const,
};

type NotificationPage = Page<NotificationResponse>;

interface MutationSnapshot {
  list: NotificationPage | undefined;
  recent: NotificationPage | undefined;
  unreadCount: number | undefined;
  localRead: number[] | undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

/** Shared optimistic updates keep the page and header bell consistent. */
export function useNotificationActions() {
  const queryClient = useQueryClient();

  const cancelAndSnapshot = async (): Promise<MutationSnapshot> => {
    await Promise.all([
      queryClient.cancelQueries({ queryKey: notificationKeys.list }),
      queryClient.cancelQueries({ queryKey: notificationKeys.recent }),
      queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount }),
    ]);

    return {
      list: queryClient.getQueryData<NotificationPage>(notificationKeys.list),
      recent: queryClient.getQueryData<NotificationPage>(
        notificationKeys.recent,
      ),
      unreadCount: queryClient.getQueryData<number>(
        notificationKeys.unreadCount,
      ),
      localRead: queryClient.getQueryData<number[]>(notificationKeys.localRead),
    };
  };

  const addLocalReadIds = (ids: number[]) => {
    if (ids.length === 0) return;
    queryClient.setQueryData<number[]>(notificationKeys.localRead, (current) =>
      Array.from(new Set([...(current ?? []), ...ids])),
    );
  };

  const rollback = (snapshot: MutationSnapshot | undefined) => {
    if (!snapshot) return;
    if (snapshot.list !== undefined) {
      queryClient.setQueryData(notificationKeys.list, snapshot.list);
    }
    if (snapshot.recent !== undefined) {
      queryClient.setQueryData(notificationKeys.recent, snapshot.recent);
    }
    if (snapshot.unreadCount !== undefined) {
      queryClient.setQueryData(
        notificationKeys.unreadCount,
        snapshot.unreadCount,
      );
    }
    if (snapshot.localRead === undefined) {
      queryClient.removeQueries({
        queryKey: notificationKeys.localRead,
        exact: true,
      });
    } else {
      queryClient.setQueryData(notificationKeys.localRead, snapshot.localRead);
    }
  };

  const markReadMutation = useMutation({
    mutationKey: [...notificationKeys.mutation, "mark-read"],
    mutationFn: (notification: NotificationResponse) =>
      markNotificationRead(notification.id),
    onMutate: async (notification) => {
      const snapshot = await cancelAndSnapshot();
      if (!notification.isRead) addLocalReadIds([notification.id]);

      if (snapshot.list) {
        queryClient.setQueryData<NotificationPage>(
          notificationKeys.list,
          (current) =>
            current ? markReadInPage(current, notification.id) : current,
        );
      }
      if (snapshot.recent) {
        queryClient.setQueryData<NotificationPage>(
          notificationKeys.recent,
          (current) =>
            current ? markReadInPage(current, notification.id) : current,
        );
      }
      queryClient.setQueryData<number>(
        notificationKeys.unreadCount,
        (current) =>
          current === undefined
            ? current
            : getUnreadCountAfterMarkRead(current, !notification.isRead),
      );

      return snapshot;
    },
    onError: (error, _notification, snapshot) => {
      rollback(snapshot);
      toast.error(errorMessage(error));
    },
    onSuccess: (serverNotification) => {
      for (const key of [notificationKeys.list, notificationKeys.recent]) {
        queryClient.setQueryData<NotificationPage>(key, (current) =>
          current
            ? markReadInPage(current, serverNotification.id, serverNotification)
            : current,
        );
      }
    },
  });

  const markAllReadMutation = useMutation({
    mutationKey: [...notificationKeys.mutation, "mark-all-read"],
    mutationFn: markAllNotificationsRead,
    onMutate: async () => {
      const snapshot = await cancelAndSnapshot();
      const unreadIds = [
        ...(snapshot.list?.content ?? []),
        ...(snapshot.recent?.content ?? []),
      ]
        .filter((item) => !item.isRead)
        .map((item) => item.id);
      addLocalReadIds(unreadIds);

      for (const key of [notificationKeys.list, notificationKeys.recent]) {
        queryClient.setQueryData<NotificationPage>(key, (current) =>
          current ? markAllReadInPage(current) : current,
        );
      }
      queryClient.setQueryData(notificationKeys.unreadCount, 0);

      return snapshot;
    },
    onError: (error, _variables, snapshot) => {
      rollback(snapshot);
      toast.error(errorMessage(error));
    },
    onSuccess: () => {
      toast.success("All notifications marked as read");
    },
  });

  return { markReadMutation, markAllReadMutation };
}
