import type { Metadata } from "next";
import { AdminUsersList } from "@/features/admin-users/components/admin-users-list";

export const metadata: Metadata = { title: "All Users" };

export default function AdminUsersPage() {
  return <AdminUsersList />;
}
