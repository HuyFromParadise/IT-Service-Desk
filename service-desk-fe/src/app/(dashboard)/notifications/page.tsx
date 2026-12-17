import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Notification Center" };

export default async function NotificationsPage() {
  const session = await getSession();
  const role = session?.activeRole ?? "EMPLOYEE";

  return (
    <PlaceholderPage
      role={role}
      path="/notifications"
      title="Notification Center"
      description="All notifications, unread items and ticket updates."
    />
  );
}
