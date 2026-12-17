import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { SessionControls } from "@/features/auth/components/session-controls";
import { SessionProvider } from "@/features/auth/components/session-provider";
import { getSession } from "@/lib/server/session";

/**
 * Minimal authenticated shell for Day 3. Day 4 replaces the header with the
 * role-aware sidebar/header shell while keeping this server-side guard.
 */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <SessionProvider>
      <div className="flex min-h-svh flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2 font-semibold">
            <LifeBuoy className="size-5" aria-hidden="true" />
            IT Service Desk
          </div>
          <SessionControls />
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </SessionProvider>
  );
}
