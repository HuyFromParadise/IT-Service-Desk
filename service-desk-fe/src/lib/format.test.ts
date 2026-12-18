import { describe, expect, it } from "vitest";
import { formatRelativeTime, getInitials } from "./format";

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
