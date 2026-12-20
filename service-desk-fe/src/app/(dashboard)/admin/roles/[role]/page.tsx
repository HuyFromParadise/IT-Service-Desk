import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoleDetail } from "@/features/admin-roles/components/role-detail";
import { isApiRole } from "@/features/admin-roles/model";

export const metadata: Metadata = { title: "Role Details" };

export default async function AdminRoleDetailPage({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  if (!isApiRole(role)) notFound();

  return <RoleDetail role={role} />;
}
