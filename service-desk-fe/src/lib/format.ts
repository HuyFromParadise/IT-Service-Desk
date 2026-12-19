/** Initials for avatars and compact user chips. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  const first = parts[0].charAt(0);
  const last = parts[parts.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const ABSOLUTE_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const INVALID_DATE_PLACEHOLDER = "—";

function toValidDate(input: Date | string): Date | null {
  const date = typeof input === "string" ? new Date(input) : input;
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Compact absolute date such as `Dec 18, 2026`. */
export function formatDate(input: Date | string | null | undefined): string {
  if (!input) return INVALID_DATE_PLACEHOLDER;
  const date = toValidDate(input);
  return date ? ABSOLUTE_DATE.format(date) : INVALID_DATE_PLACEHOLDER;
}

/** Absolute date and time such as `Dec 13, 2026, 10:00 AM`. */
export function formatDateTime(
  input: Date | string | null | undefined,
): string {
  if (!input) return INVALID_DATE_PLACEHOLDER;
  const date = toValidDate(input);
  return date ? DATE_TIME.format(date) : INVALID_DATE_PLACEHOLDER;
}

/** Long weekday date such as `Friday, December 18, 2026`. */
export function formatLongDate(input: Date | string): string {
  const date = toValidDate(input);
  return date ? LONG_DATE.format(date) : INVALID_DATE_PLACEHOLDER;
}

/**
 * Compact relative timestamp for tables, comment threads and notifications.
 * Future timestamps are clamped to "just now" (clock skew tolerance).
 */
export function formatRelativeTime(
  input: Date | string,
  now: Date = new Date(),
): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < MINUTE_MS) return "just now";

  const minutes = Math.floor(diffMs / MINUTE_MS);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(diffMs / HOUR_MS);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(diffMs / DAY_MS);
  if (days < 7) return `${days}d ago`;

  return ABSOLUTE_DATE.format(date);
}
