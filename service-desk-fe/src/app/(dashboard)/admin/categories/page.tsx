import type { Metadata } from "next";
import { CategoriesList } from "@/features/admin-categories/components/categories-list";

export const metadata: Metadata = { title: "Category List" };

export default function AdminCategoriesPage() {
  return <CategoriesList />;
}
