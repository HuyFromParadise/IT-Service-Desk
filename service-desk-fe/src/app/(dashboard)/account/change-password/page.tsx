import type { Metadata } from "next";
import { ChangePasswordForm } from "@/features/profile/components/change-password-form";

export const metadata: Metadata = { title: "Change Password" };

export default function ChangePasswordPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Change Password
        </h1>
        <p className="text-sm text-muted-foreground">
          Update the password for your account.
        </p>
      </div>
      <section className="max-w-xl rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
        <ChangePasswordForm />
      </section>
    </div>
  );
}
