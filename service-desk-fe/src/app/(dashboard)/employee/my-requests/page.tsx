import type { Metadata } from "next";
import { MyRequestsPage } from "@/features/my-requests/components/my-requests-page";

export const metadata: Metadata = { title: "My Requests" };

export default function EmployeeMyRequestsPage() {
  return <MyRequestsPage />;
}
