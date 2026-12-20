import type { Metadata } from "next";
import { PermissionsMatrix } from "@/features/admin-roles/components/permissions-matrix";

export const metadata: Metadata = { title: "Permissions" };

export default function AdminPermissionsPage() {
  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Permissions</h1>
        <p className="text-sm text-muted-foreground">
          Reference mapping of permission groups to the built-in application
          roles.
        </p>
      </header>
      <PermissionsMatrix />
    </div>
  );
}
