import type { Metadata } from "next";
import { MyRequestsView } from "@/features/my-requests/components/my-requests-view";

export const metadata: Metadata = { title: "My Requests" };

export default function EmployeeMyRequestsPage() {
  return <MyRequestsView />;
}
