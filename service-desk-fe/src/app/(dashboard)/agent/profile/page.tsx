import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "My Profile" };

export default function AgentProfilePage() {
  return (
    <PlaceholderPage
      role="AGENT"
      path="/agent/profile"
      title="My Profile"
      description="View and update your profile and password."
    />
  );
}
