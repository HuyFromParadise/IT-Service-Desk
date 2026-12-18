import { api } from "@/lib/axios";
import type {
  NotificationResponse,
  Page,
  UnreadCountResponse,
} from "@/types/api";

interface NotificationPageQuery {
  page: number;
  size: number;
}

export async function getNotifications({
  page,
  size,
}: NotificationPageQuery): Promise<Page<NotificationResponse>> {
  const { data } = await api.get<Page<NotificationResponse>>("/notifications", {
    params: { page, size, sort: "createdAt,DESC" },
  });
  return data;
}

export async function getUnreadNotificationCount(): Promise<number> {
  const { data } = await api.get<UnreadCountResponse>(
    "/notifications/unread-count",
  );
  return data.unreadCount;
}

export async function markNotificationRead(
  notificationId: number,
): Promise<NotificationResponse> {
  const { data } = await api.patch<NotificationResponse>(
    `/notifications/${notificationId}/read`,
  );
  return data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.patch<void>("/notifications/read-all");
}
