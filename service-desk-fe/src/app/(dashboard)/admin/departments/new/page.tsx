import type { Metadata } from "next";
import { DepartmentForm } from "@/features/admin-departments/components/department-form";

export const metadata: Metadata = { title: "Create Department" };

export default function AdminDepartmentsNewPage() {
  return <DepartmentForm />;
}
