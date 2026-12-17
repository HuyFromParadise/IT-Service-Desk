import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Create User" };

export default function AdminUsersNewPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/users/new"
      title="Create User"
      description="Add a new user account and assign roles and department."
    />
  );
}
