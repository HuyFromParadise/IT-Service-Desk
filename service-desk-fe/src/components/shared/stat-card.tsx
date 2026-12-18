import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Minus,
  type LucideIcon,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface StatTrend {
  value: string;
  label?: string;
  direction?: "up" | "down" | "neutral";
  /** Whether the trend is desirable (green) or not (red). */
  positive?: boolean;
}

export interface StatCardProps {
  title: string;
  value: ReactNode;
  icon?: LucideIcon;
  trend?: StatTrend;
  footer?: ReactNode;
  loading?: boolean;
  className?: string;
}

function TrendIcon({ direction }: { direction: StatTrend["direction"] }) {
  if (direction === "down") return <ArrowDown aria-hidden="true" />;
  if (direction === "neutral") return <Minus aria-hidden="true" />;
  return <ArrowUp aria-hidden="true" />;
}

export function StatCard({
  title,
  value,
  icon: Icon,
  trend,
  footer,
  loading = false,
  className,
}: StatCardProps) {
  const trendTone =
    trend?.positive === false
      ? "text-red-700 dark:text-red-400"
      : trend?.positive === true
        ? "text-green-700 dark:text-green-400"
        : "text-muted-foreground";

  return (
    <Card aria-busy={loading || undefined} className={cn(className)}>
      <CardHeader className="flex items-start justify-between gap-3">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        {Icon ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-1.5">
        {loading ? (
          <div role="status" aria-label={`Loading ${title}`}>
            <Skeleton className="h-8 w-24" />
          </div>
        ) : (
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </p>
        )}
        {!loading && trend ? (
          <p className={cn("flex items-center gap-1 text-xs", trendTone)}>
            <TrendIcon direction={trend.direction} />
            <span className="font-medium">{trend.value}</span>
            {trend.label ? (
              <span className="text-muted-foreground">{trend.label}</span>
            ) : null}
          </p>
        ) : null}
      </CardContent>
      {footer ? <CardFooter>{footer}</CardFooter> : null}
    </Card>
  );
}
