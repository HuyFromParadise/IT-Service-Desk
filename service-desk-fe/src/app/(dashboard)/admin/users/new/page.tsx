import type { Metadata } from "next";
import { CreateUserForm } from "@/features/admin-users/components/create-user-form";

export const metadata: Metadata = { title: "Create User" };

export default function AdminUsersNewPage() {
  return <CreateUserForm />;
}
