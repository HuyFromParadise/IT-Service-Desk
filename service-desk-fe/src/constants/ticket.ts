export const TICKET_STATUSES = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const SLA_STATUSES = ["ON_TRACK", "AT_RISK", "BREACHED"] as const;

export type SlaStatus = (typeof SLA_STATUSES)[number];

export type BadgeTone =
  | "blue"
  | "indigo"
  | "orange"
  | "yellow"
  | "green"
  | "gray"
  | "purple"
  | "red";

export interface BadgeMeta {
  /** Human-readable label; color is never the only signal. */
  label: string;
  tone: BadgeTone;
  /** lucide-react icon name, resolved by the badge component. */
  icon: string;
}

export const TICKET_STATUS_META: Record<TicketStatus, BadgeMeta> = {
  NEW: { label: "New", tone: "blue", icon: "sparkles" },
  OPEN: { label: "Open", tone: "indigo", icon: "circle-dot" },
  IN_PROGRESS: { label: "In Progress", tone: "orange", icon: "loader" },
  WAITING_FOR_EMPLOYEE: {
    label: "Waiting for Employee",
    tone: "yellow",
    icon: "clock",
  },
  RESOLVED: { label: "Resolved", tone: "green", icon: "check-circle" },
  CLOSED: { label: "Closed", tone: "gray", icon: "archive" },
  REOPENED: { label: "Reopened", tone: "purple", icon: "rotate-ccw" },
  CANCELLED: { label: "Cancelled", tone: "gray", icon: "x-circle" },
};

export const TICKET_PRIORITY_META: Record<TicketPriority, BadgeMeta> = {
  LOW: { label: "Low", tone: "gray", icon: "arrow-down" },
  MEDIUM: { label: "Medium", tone: "blue", icon: "minus" },
  HIGH: { label: "High", tone: "orange", icon: "arrow-up" },
  CRITICAL: { label: "Critical", tone: "red", icon: "alert-triangle" },
};

export const SLA_STATUS_META: Record<SlaStatus, BadgeMeta> = {
  ON_TRACK: { label: "On Track", tone: "green", icon: "shield-check" },
  AT_RISK: { label: "At Risk", tone: "yellow", icon: "clock-alert" },
  BREACHED: { label: "Breached", tone: "red", icon: "shield-x" },
};
