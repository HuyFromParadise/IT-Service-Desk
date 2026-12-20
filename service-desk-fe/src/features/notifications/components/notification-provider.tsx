"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createPollingRealtime,
  type PollingRealtimeOptions,
} from "@/lib/realtime";
import type { NotificationResponse, Page } from "@/types/api";
import { getNotifications, getUnreadNotificationCount } from "../api";
import {
  mergeRecentPage,
  reconcileNotificationListPage,
} from "../model";
import { notificationKeys } from "../use-notification-actions";

const POLL_PAGE_SIZE = 20;
const MAX_SYNC_PAGES = 10;
const MAX_SEEN_IDS = 200;

function rememberSeenId(seen: Set<number>, id: number): void {
  seen.add(id);
  while (seen.size > MAX_SEEN_IDS) {
    const oldest = seen.values().next().value;
    if (oldest === undefined) break;
    seen.delete(oldest);
  }
}

function isNotificationMutationKey(key: unknown): boolean {
  return (
    Array.isArray(key) &&
    key[0] === notificationKeys.mutation[0] &&
    key[1] === notificationKeys.mutation[1]
  );
}

function hasPendingNotificationMutation(
  queryClient: ReturnType<typeof useQueryClient>,
): boolean {
  return queryClient
    .getMutationCache()
    .getAll()
    .some(
      (mutation) =>
        isNotificationMutationKey(mutation.options.mutationKey) &&
        mutation.state.status === "pending",
    );
}

/**
 * A poll that overlaps a mark-read mutation must not write a pre-mutation
 * server count back over the optimistic/reconciled cache.
 */
function hasOverlappingNotificationMutation(
  queryClient: ReturnType<typeof useQueryClient>,
  startedAt: number,
  pendingAtStart: boolean,
): boolean {
  if (pendingAtStart) return true;
  return queryClient
    .getMutationCache()
    .getAll()
    .some(
      (mutation) =>
        isNotificationMutationKey(mutation.options.mutationKey) &&
        (mutation.state.status === "pending" ||
          mutation.state.submittedAt >= startedAt),
    );
}

function collectUntilSeen(
  items: readonly NotificationResponse[],
  seenIds: ReadonlySet<number>,
): { fresh: NotificationResponse[]; reachedSeen: boolean } {
  const fresh: NotificationResponse[] = [];
  for (const item of items) {
    if (seenIds.has(item.id)) return { fresh, reachedSeen: true };
    fresh.push(item);
  }
  return { fresh, reachedSeen: false };
}

interface NotificationProviderProps
  extends Pick<
    PollingRealtimeOptions,
    "visibleIntervalMs" | "backgroundIntervalMs"
  > {
  children?: React.ReactNode;
}

/**
 * App-wide notification polling. Keeps the header bell, the full list and the
 * unread badge in sync through the query cache instead of full page refetches.
 * A new unread notification produces one toast keyed by its server ID.
 */
export function NotificationProvider({
  children,
  visibleIntervalMs,
  backgroundIntervalMs,
}: NotificationProviderProps) {
  const queryClient = useQueryClient();

  React.useEffect(() => {
    let disposed = false;
    let initialized = false;
    let syncing = false;
    let pendingSync = false;
    const seenIds = new Set<number>();

    async function sync(): Promise<void> {
      if (disposed) return;
      if (syncing) {
        pendingSync = true;
        return;
      }
      syncing = true;
      const startedAt = Date.now();
      const mutationPendingAtStart = hasPendingNotificationMutation(queryClient);

      try {
        const [firstPageResult, countResult] = await Promise.allSettled([
          getNotifications({ page: 0, size: POLL_PAGE_SIZE }),
          getUnreadNotificationCount(),
        ]);
        if (disposed) return;

        const localRead = new Set(
          queryClient.getQueryData<number[]>(notificationKeys.localRead) ?? [],
        );
        const newIncoming: NotificationResponse[] = [];
        let fetched: NotificationResponse[] = [];

        if (firstPageResult.status === "fulfilled") {
          const firstPage = firstPageResult.value;
          const cached = queryClient.getQueryData<Page<NotificationResponse>>(
            notificationKeys.recent,
          );
          const wasInitialized = initialized;
          const scanForNew = wasInitialized || cached !== undefined;

          if (!initialized) {
            const baseline = cached?.content ?? firstPage.content;
            for (const item of baseline) rememberSeenId(seenIds, item.id);
            initialized = true;
          }

          fetched = [...firstPage.content];
          if (scanForNew) {
            const firstBatch = collectUntilSeen(firstPage.content, seenIds);
            newIncoming.push(...firstBatch.fresh);

            // With many notifications between polls, continue into older pages
            // until the previously seen boundary is reached (bounded).
            let previousPage = firstPage;
            let pageNumber = 1;
            let reachedSeen = firstBatch.reachedSeen;
            while (
              !reachedSeen &&
              !previousPage.last &&
              previousPage.content.length === POLL_PAGE_SIZE &&
              pageNumber < MAX_SYNC_PAGES
            ) {
              try {
                const nextPage = await getNotifications({
                  page: pageNumber,
                  size: POLL_PAGE_SIZE,
                });
                if (disposed) return;
                const batch = collectUntilSeen(nextPage.content, seenIds);
                newIncoming.push(...batch.fresh);
                fetched.push(...nextPage.content);
                reachedSeen = batch.reachedSeen;
                previousPage = nextPage;
                pageNumber += 1;
              } catch {
                break;
              }
            }
          }

          for (const item of fetched) rememberSeenId(seenIds, item.id);

          const mergedRecent = mergeRecentPage(cached, firstPage, localRead);
          queryClient.setQueryData(notificationKeys.recent, mergedRecent);

          const cachedList = queryClient.getQueryData<
            Page<NotificationResponse>
          >(notificationKeys.list);
          if (cachedList) {
            const incomingForList = new Map<number, NotificationResponse>();
            for (const item of [...firstPage.content, ...newIncoming]) {
              if (!incomingForList.has(item.id)) {
                incomingForList.set(item.id, item);
              }
            }
            queryClient.setQueryData(
              notificationKeys.list,
              reconcileNotificationListPage(
                cachedList,
                [...incomingForList.values()],
                localRead,
              ),
            );
          }

          // Once a poll confirms a notification is read, drop the local
          // override so it cannot leak into later state or grow unbounded.
          if (localRead.size > 0) {
            const confirmedRead = new Set(
              fetched.filter((item) => item.isRead).map((item) => item.id),
            );
            if (confirmedRead.size > 0) {
              const remaining = [...localRead].filter(
                (id) => !confirmedRead.has(id),
              );
              if (remaining.length !== localRead.size) {
                queryClient.setQueryData(notificationKeys.localRead, remaining);
              }
            }
          }

          const newUnread = newIncoming.filter((item) => !item.isRead);
          for (const item of [...newUnread].reverse()) {
            toast(item.title, {
              id: `notification-${item.id}`,
              description: item.message,
            });
          }
        }

        const newUnreadCount = newIncoming.filter(
          (item) => !item.isRead,
        ).length;
        const applyUnreadDelta = () => {
          if (newUnreadCount === 0) return;
          queryClient.setQueryData<number>(
            notificationKeys.unreadCount,
            (current) => (current ?? 0) + newUnreadCount,
          );
        };

        const mutationOverlap = hasOverlappingNotificationMutation(
          queryClient,
          startedAt,
          mutationPendingAtStart,
        );
        if (!mutationOverlap && countResult.status === "fulfilled") {
          queryClient.setQueryData(
            notificationKeys.unreadCount,
            countResult.value,
          );
        } else {
          applyUnreadDelta();
        }
      } finally {
        syncing = false;
        if (pendingSync && !disposed) {
          pendingSync = false;
          void sync();
        }
      }
    }

    const realtime = createPollingRealtime({
      visibleIntervalMs,
      backgroundIntervalMs,
    });
    const unsubscribe = realtime.subscribe(() => {
      void sync();
    });
    realtime.start();

    return () => {
      disposed = true;
      unsubscribe();
      realtime.stop();
    };
  }, [backgroundIntervalMs, queryClient, visibleIntervalMs]);

  return <>{children}</>;
}
