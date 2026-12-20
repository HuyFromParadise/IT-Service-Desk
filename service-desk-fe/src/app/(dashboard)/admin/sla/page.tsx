import type { Metadata } from "next";
import { SlaPoliciesList } from "@/features/admin-sla/components/sla-policies-list";

export const metadata: Metadata = { title: "SLA Policies" };

export default function AdminSlaPage() {
  return <SlaPoliciesList />;
}
