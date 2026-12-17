import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Roles" };

export default function AdminRolesPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/roles"
      title="Roles"
      description="Review application roles and the users assigned to them."
    />
  );
}
