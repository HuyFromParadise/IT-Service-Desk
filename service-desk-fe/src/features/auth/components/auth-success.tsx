import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AuthSuccessProps {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}

/** Shared success state for register, forgot-password and reset-password flows. */
export function AuthSuccess({
  title,
  description,
  actionLabel,
  actionHref,
}: AuthSuccessProps) {
  return (
    <div className="space-y-4 text-center" role="status">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <CircleCheck className="size-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className={cn(buttonVariants({ className: "w-full" }))}
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
