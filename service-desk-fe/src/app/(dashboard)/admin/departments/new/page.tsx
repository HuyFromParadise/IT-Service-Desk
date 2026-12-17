import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Create Department" };

export default function AdminDepartmentsNewPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/departments/new"
      title="Create Department"
      description="Create a department and assign its manager."
    />
  );
}
