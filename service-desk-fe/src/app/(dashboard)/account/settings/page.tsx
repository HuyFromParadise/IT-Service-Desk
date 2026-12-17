import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Account Settings" };

export default async function AccountSettingsPage() {
  const session = await getSession();
  const role = session?.activeRole ?? "EMPLOYEE";

  return (
    <PlaceholderPage
      role={role}
      path="/account/settings"
      title="Account Settings"
      description="Manage notification preferences, timezone and account options."
    />
  );
}
