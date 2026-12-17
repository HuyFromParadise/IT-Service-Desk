import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Department List" };

export default function AdminDepartmentsPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/departments"
      title="Department List"
      description="Manage departments, managers and department status."
    />
  );
}
