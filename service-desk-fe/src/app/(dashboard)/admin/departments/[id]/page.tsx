import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DepartmentDetail } from "@/features/admin-departments/components/department-detail";

export const metadata: Metadata = { title: "Department Details" };

function parseDepartmentId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export default async function AdminDepartmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const departmentId = parseDepartmentId(rawId);
  if (departmentId === null) notFound();

  return <DepartmentDetail departmentId={departmentId} />;
}
