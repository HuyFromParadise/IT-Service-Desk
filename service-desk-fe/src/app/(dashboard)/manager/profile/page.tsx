import type { Metadata } from "next";
import { ProfileView } from "@/features/profile/components/profile-view";

export const metadata: Metadata = { title: "My Profile" };

export default function ManagerProfilePage() {
  return <ProfileView />;
}
