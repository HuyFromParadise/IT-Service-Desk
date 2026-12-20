import type { Metadata } from "next";
import { AdminSettings } from "@/features/admin-settings/components/admin-settings";

export const metadata: Metadata = { title: "System Settings" };

export default function AdminSettingsPage() {
  return <AdminSettings />;
}
