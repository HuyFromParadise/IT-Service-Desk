import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UserDetail } from "@/features/admin-users/components/user-detail";

export const metadata: Metadata = { title: "User Details" };

function parseUserId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const userId = parseUserId(rawId);
  if (userId === null) notFound();

  return <UserDetail userId={userId} />;
}
