import {
  Archive,
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleDot,
  CircleX,
  Clock,
  ClockExclamationPoint,
  Loader,
  Minus,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  Sparkles,
  TriangleExclamationPoint,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  SLA_STATUS_META,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type BadgeMeta,
  type BadgeTone,
  type SlaStatusValue,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import { cn } from "@/lib/utils";

const TONE_CLASSES: Record<BadgeTone, string> = {
  blue: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300",
  indigo:
    "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300",
  orange:
    "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/50 dark:text-orange-300",
  yellow:
    "border-yellow-200 bg-yellow-50 text-yellow-800 dark:border-yellow-900/60 dark:bg-yellow-950/50 dark:text-yellow-300",
  green:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300",
  gray: "border-border bg-muted text-foreground",
  purple:
    "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900/60 dark:bg-purple-950/50 dark:text-purple-300",
  red: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
};

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  "circle-dot": CircleDot,
  loader: Loader,
  clock: Clock,
  "check-circle": CircleCheck,
  archive: Archive,
  "rotate-ccw": RotateCcw,
  "x-circle": CircleX,
  "arrow-down": ArrowDown,
  minus: Minus,
  "arrow-up": ArrowUp,
  "alert-triangle": TriangleExclamationPoint,
  "shield-check": ShieldCheck,
  "clock-alert": ClockExclamationPoint,
  "shield-x": ShieldX,
};

function MetaBadge({
  meta,
  showIcon = true,
  className,
}: {
  meta: BadgeMeta;
  showIcon?: boolean;
  className?: string;
}) {
  const Icon = ICONS[meta.icon] ?? CircleDot;

  return (
    <Badge
      variant="outline"
      data-tone={meta.tone}
      className={cn("gap-1 font-medium", TONE_CLASSES[meta.tone], className)}
    >
      {showIcon ? <Icon aria-hidden="true" /> : null}
      {meta.label}
    </Badge>
  );
}

export function StatusBadge({
  status,
  showIcon = true,
  className,
}: {
  status: TicketStatus;
  showIcon?: boolean;
  className?: string;
}) {
  return (
    <MetaBadge
      meta={TICKET_STATUS_META[status]}
      showIcon={showIcon}
      className={className}
    />
  );
}

export function PriorityBadge({
  priority,
  showIcon = true,
  className,
}: {
  priority: TicketPriority;
  showIcon?: boolean;
  className?: string;
}) {
  return (
    <MetaBadge
      meta={TICKET_PRIORITY_META[priority]}
      showIcon={showIcon}
      className={className}
    />
  );
}

export function SlaBadge({
  status,
  showIcon = true,
  className,
}: {
  status: SlaStatusValue;
  showIcon?: boolean;
  className?: string;
}) {
  const meta: BadgeMeta = SLA_STATUS_META[status] ?? {
    label: String(status),
    tone: "gray",
    icon: "minus",
  };
  return <MetaBadge meta={meta} showIcon={showIcon} className={className} />;
}
