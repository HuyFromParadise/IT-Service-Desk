import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "My Requests" };

export default function EmployeeMyRequestsPage() {
  return (
    <PlaceholderPage
      role="EMPLOYEE"
      path="/employee/my-requests"
      title="My Requests"
      description="All support requests you have submitted."
    />
  );
}
