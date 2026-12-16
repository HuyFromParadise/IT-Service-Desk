import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  MessagesSquare,
  ShieldCheck,
} from "lucide-react";

const HIGHLIGHTS = [
  { icon: CheckCircle2, text: "Report IT issues in under a minute" },
  { icon: Clock, text: "Track progress and SLA deadlines in real time" },
  { icon: MessagesSquare, text: "Talk directly with the IT support agent" },
];

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  if (cookieStore.has("sd_access") || cookieStore.has("sd_refresh")) {
    redirect("/");
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-primary-foreground/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-primary-foreground/10 blur-3xl"
        />

        <div className="relative flex items-center gap-2 text-lg font-semibold">
          <LifeBuoy className="size-6" aria-hidden="true" />
          IT Service Desk
        </div>

        <div className="relative max-w-md space-y-6">
          <ShieldCheck className="size-10 opacity-80" aria-hidden="true" />
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight">
              IT support that keeps you moving.
            </h2>
            <p className="text-sm text-primary-foreground/80">
              Submit requests, follow every update and work with the support
              team from one place.
            </p>
          </div>
          <ul className="space-y-3 text-sm">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon
                  className="size-4 shrink-0 opacity-80"
                  aria-hidden="true"
                />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/70">
          Internal platform — authorized users only.
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 flex items-center gap-2 text-lg font-semibold lg:hidden">
          <LifeBuoy className="size-6" aria-hidden="true" />
          IT Service Desk
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
