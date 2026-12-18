import {
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import type { RecentActivityDto } from "@/types/api";

export interface ActivityDescription {
  /** Short category shown as the item heading. */
  label: string;
  /** Full sentence describing what happened. */
  detail: string;
}

function humanizeEnum(value: string): string {
  const words = value.toLowerCase().split("_").filter(Boolean);
  const text = words.join(" ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Update";
}

function statusLabel(value: string | null): string {
  if (!value) return "Unknown";
  return TICKET_STATUS_META[value as TicketStatus]?.label ?? humanizeEnum(value);
}

function priorityLabel(value: string | null): string {
  if (!value) return "Unknown";
  return (
    TICKET_PRIORITY_META[value as TicketPriority]?.label ?? humanizeEnum(value)
  );
}

function actorName(activity: RecentActivityDto): string {
  return activity.changedByName?.trim() || "Someone";
}

/** Turn a backend history entry into panel copy with no raw enum values. */
export function describeActivity(
  activity: RecentActivityDto,
): ActivityDescription {
  const actor = actorName(activity);
  const ticket = activity.ticketNumber || `Ticket #${activity.ticketId}`;

  switch (activity.actionType) {
    case "COMMENT_ADDED":
      return {
        label: "New comment",
        detail: `${actor} commented on ${ticket}.`,
      };
    case "COMMENT_DELETED":
      return {
        label: "Comment removed",
        detail: `${actor} removed a comment on ${ticket}.`,
      };
    case "STATUS_CHANGED":
      return {
        label: "Status changed",
        detail: `${ticket} moved from ${statusLabel(activity.oldValue)} to ${statusLabel(activity.newValue)}.`,
      };
    case "ASSIGNED":
      return {
        label: "Agent assignment",
        detail: `${actor} assigned ${ticket} to ${activity.newValue ?? "an agent"}.`,
      };
    case "REASSIGNED":
      return {
        label: "Agent assignment",
        detail: `${actor} reassigned ${ticket} to ${activity.newValue ?? "another agent"}.`,
      };
    case "UNASSIGNED":
      return {
        label: "Agent assignment",
        detail: `${actor} unassigned ${ticket}.`,
      };
    case "RESOLVED":
      return {
        label: "Resolution update",
        detail: `${actor} marked ${ticket} as resolved.`,
      };
    case "CLOSED":
      return {
        label: "Resolution update",
        detail: `${actor} closed ${ticket}.`,
      };
    case "REOPENED":
      return {
        label: "Ticket reopened",
        detail: `${actor} reopened ${ticket}.`,
      };
    case "PRIORITY_CHANGED":
      return {
        label: "Priority changed",
        detail: `${ticket} priority changed from ${priorityLabel(activity.oldValue)} to ${priorityLabel(activity.newValue)}.`,
      };
    case "CREATED":
      return {
        label: "Ticket created",
        detail: `${actor} created ${ticket}.`,
      };
    default:
      return {
        label: humanizeEnum(activity.actionType),
        detail: `${actor} updated ${ticket}.`,
      };
  }
}
