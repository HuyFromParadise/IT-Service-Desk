import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "General Settings" };

export default function AdminSettingsPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/settings"
      title="General Settings"
      description="Configure system-wide general settings."
    />
  );
}
