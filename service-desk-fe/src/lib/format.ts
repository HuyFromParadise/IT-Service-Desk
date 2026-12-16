const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const ABSOLUTE_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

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
