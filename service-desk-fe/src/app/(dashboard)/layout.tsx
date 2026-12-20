import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { QueryProvider } from "@/components/layout/query-provider";
import { SessionProvider } from "@/features/auth/components/session-provider";
import { NotificationProvider } from "@/features/notifications/components/notification-provider";
import { getSession } from "@/lib/server/session";

/**
 * Authenticated application shell. The server guard checks the session cookie
 * before rendering; `proxy.ts` already gates each role area and Spring Boot
 * remains the authority for every API call.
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
    <SessionProvider initialRole={session.activeRole}>
      <QueryProvider>
        <NotificationProvider>
          <DashboardShell role={session.activeRole}>
            {children}
          </DashboardShell>
        </NotificationProvider>
      </QueryProvider>
    </SessionProvider>
  );
}
