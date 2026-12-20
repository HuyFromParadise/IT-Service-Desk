import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DepartmentForm } from "@/features/admin-departments/components/department-form";

export const metadata: Metadata = { title: "Edit Department" };

function parseDepartmentId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export default async function AdminDepartmentEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const departmentId = parseDepartmentId(rawId);
  if (departmentId === null) notFound();

  return <DepartmentForm departmentId={departmentId} />;
}
