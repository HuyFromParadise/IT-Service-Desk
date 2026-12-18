import type { Metadata } from "next";
import { NotificationsView } from "@/features/notifications/components/notifications-view";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Notification Center" };

export default async function NotificationsPage() {
  const session = await getSession();
  const role = session?.activeRole ?? "EMPLOYEE";

  return <NotificationsView role={role} />;
}
