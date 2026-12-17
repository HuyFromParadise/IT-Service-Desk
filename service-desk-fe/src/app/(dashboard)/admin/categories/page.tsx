import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Category List" };

export default function AdminCategoriesPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/categories"
      title="Category List"
      description="Manage ticket categories used when submitting requests."
    />
  );
}
