import type { Metadata } from "next";
import { EmployeeProfile } from "@/features/profile/components/employee-profile";

export const metadata: Metadata = { title: "My Profile" };

export default function EmployeeProfilePage() {
  return <EmployeeProfile />;
}
