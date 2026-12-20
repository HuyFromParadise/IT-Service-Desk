import type { Metadata } from "next";
import { DepartmentsList } from "@/features/admin-departments/components/departments-list";

export const metadata: Metadata = { title: "Departments" };

export default function AdminDepartmentsPage() {
  return <DepartmentsList />;
}
