import type { Metadata } from "next";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
      <ShieldOff className="size-10 text-destructive" aria-hidden="true" />
      <p className="text-sm font-medium text-muted-foreground">Error 403</p>
      <h1 className="text-2xl font-semibold tracking-tight">
        You don&apos;t have access to this area
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Your account doesn&apos;t include the role required for this page. Go
        back to your dashboard to continue.
      </p>
      <Link href="/" className={buttonVariants()}>
        Go to my dashboard
      </Link>
    </main>
  );
}
