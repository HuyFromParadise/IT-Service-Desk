import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Change Password" };

export default async function ChangePasswordPage() {
  const session = await getSession();
  const role = session?.activeRole ?? "EMPLOYEE";

  return (
    <PlaceholderPage
      role={role}
      path="/account/change-password"
      title="Change Password"
      description="Update the password for your account."
    />
  );
}
