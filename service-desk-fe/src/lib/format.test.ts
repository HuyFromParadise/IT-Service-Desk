import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatLongDate,
  formatRelativeTime,
  getInitials,
} from "./format";

const NOW = new Date("2026-12-16T12:00:00.000Z");

function secondsAgo(seconds: number): Date {
  return new Date(NOW.getTime() - seconds * 1000);
}

describe("formatRelativeTime", () => {
  it("shows 'just now' for timestamps under a minute old", () => {
    expect(formatRelativeTime(secondsAgo(0), NOW)).toBe("just now");
    expect(formatRelativeTime(secondsAgo(59), NOW)).toBe("just now");
  });

  it("shows minutes for timestamps under an hour old", () => {
    expect(formatRelativeTime(secondsAgo(60), NOW)).toBe("1m ago");
    expect(formatRelativeTime(secondsAgo(59 * 60), NOW)).toBe("59m ago");
  });

  it("shows hours for timestamps under a day old", () => {
    expect(formatRelativeTime(secondsAgo(60 * 60), NOW)).toBe("1h ago");
    expect(formatRelativeTime(secondsAgo(23 * 60 * 60), NOW)).toBe("23h ago");
  });

  it("shows days for timestamps under a week old", () => {
    expect(formatRelativeTime(secondsAgo(24 * 60 * 60), NOW)).toBe("1d ago");
    expect(formatRelativeTime(secondsAgo(6 * 24 * 60 * 60), NOW)).toBe("6d ago");
  });

  it("falls back to an absolute date beyond a week", () => {
    expect(formatRelativeTime(new Date("2026-12-06T12:00:00.000Z"), NOW)).toBe(
      "Dec 6, 2026",
    );
  });

  it("accepts ISO strings as well as Date objects", () => {
    expect(formatRelativeTime("2026-12-16T11:55:00.000Z", NOW)).toBe("5m ago");
  });

  it("never shows a negative relative time for future timestamps", () => {
    expect(formatRelativeTime(new Date("2026-12-16T12:30:00.000Z"), NOW)).toBe(
      "just now",
    );
  });
});

describe("getInitials", () => {
  it("uses the first and last name", () => {
    expect(getInitials("Ada Lovelace")).toBe("AL");
    expect(getInitials("  Grace   Brewster Murray Hopper ")).toBe("GH");
  });

  it("falls back to a single letter or question mark", () => {
    expect(getInitials("Cher")).toBe("C");
    expect(getInitials("   ")).toBe("?");
    expect(getInitials("")).toBe("?");
  });
});

describe("formatDate", () => {
  it("formats a compact absolute date from Date or ISO input", () => {
    expect(formatDate(new Date("2026-12-18T12:00:00.000Z"))).toBe(
      "Dec 18, 2026",
    );
    expect(formatDate("2026-01-05T08:00:00.000Z")).toBe("Jan 5, 2026");
  });

  it("returns a placeholder for invalid or missing values", () => {
    expect(formatDate("not-a-date")).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
  });
});

describe("formatDateTime", () => {
  it("formats an absolute date and time for history tables", () => {
    expect(formatDateTime("2026-12-13T10:00:00.000Z")).toBe(
      "Dec 13, 2026, 10:00 AM",
    );
    expect(formatDateTime(new Date("2026-12-15T23:30:00.000Z"))).toBe(
      "Dec 15, 2026, 11:30 PM",
    );
  });

  it("returns a placeholder for invalid or missing values", () => {
    const placeholder = formatDate(null);
    expect(formatDateTime("not-a-date")).toBe(placeholder);
    expect(formatDateTime(null)).toBe(placeholder);
    expect(formatDateTime(undefined)).toBe(placeholder);
  });
});

describe("formatLongDate", () => {
  it("formats a weekday date for the dashboard welcome header", () => {
    expect(formatLongDate(new Date("2026-12-18T12:00:00.000Z"))).toBe(
      "Friday, December 18, 2026",
    );
  });
});
