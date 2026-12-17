import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "All Users" };

export default function AdminUsersPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/users"
      title="All Users"
      description="Manage user accounts, roles, departments and account status."
    />
  );
}
