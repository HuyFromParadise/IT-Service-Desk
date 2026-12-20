import type { Metadata } from "next";
import { RoleList } from "@/features/admin-roles/components/role-list";

export const metadata: Metadata = { title: "Roles" };

export default function AdminRolesPage() {
  return <RoleList />;
}
