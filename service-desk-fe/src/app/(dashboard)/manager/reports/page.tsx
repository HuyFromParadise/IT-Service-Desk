import type { Metadata } from "next";
import { ManagerReports } from "@/features/manager-reports/components/manager-reports";

export const metadata: Metadata = { title: "Department Reports" };

export default function ManagerReportsPage() {
  return <ManagerReports />;
}
