import type { Metadata } from "next";
import { AgentProfile } from "@/features/profile/components/agent-profile";

export const metadata: Metadata = { title: "My Profile" };

export default function AgentProfilePage() {
  return <AgentProfile />;
}
