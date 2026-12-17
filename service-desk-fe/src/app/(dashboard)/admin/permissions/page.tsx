import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Permissions" };

export default function AdminPermissionsPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/permissions"
      title="Permissions"
      description="Inspect permission groups available to each role."
    />
  );
}
