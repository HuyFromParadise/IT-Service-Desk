import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { computeSlaCountdown, useSlaCountdown } from "./use-sla-countdown";

const NOW = new Date("2026-12-18T12:00:00.000Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

describe("useSlaCountdown", () => {
  it("reports on-track tickets beyond the at-risk window", () => {
    const result = renderHook(() =>
      useSlaCountdown(at(3 * HOUR), { now: NOW }),
    ).result.current;

    expect(result).toEqual({
      state: "ON_TRACK",
      humanRemaining: "3 hours remaining",
      msRemaining: 3 * HOUR,
    });
  });

  it("reports at-risk at exactly the threshold and inside it", () => {
    expect(
      renderHook(() =>
        useSlaCountdown(at(60 * MINUTE), { now: NOW, atRiskMinutes: 60 }),
      ).result.current?.state,
    ).toBe("AT_RISK");

    expect(
      renderHook(() =>
        useSlaCountdown(at(25 * MINUTE), { now: NOW, atRiskMinutes: 60 }),
      ).result.current,
    ).toEqual({
      state: "AT_RISK",
      humanRemaining: "25 minutes remaining",
      msRemaining: 25 * MINUTE,
    });
  });

  it("reports breached exactly at the deadline and clamps overdue durations", () => {
    expect(
      renderHook(() => useSlaCountdown(NOW, { now: NOW })).result.current,
    ).toEqual({
      state: "BREACHED",
      humanRemaining: "Overdue by less than a minute",
      msRemaining: 0,
    });

    expect(
      renderHook(() =>
        useSlaCountdown(at(-2 * HOUR), { now: NOW }),
      ).result.current,
    ).toEqual({
      state: "BREACHED",
      humanRemaining: "Overdue by 2 hours",
      msRemaining: -2 * HOUR,
    });

    expect(
      renderHook(() =>
        useSlaCountdown(at(-25 * MINUTE), { now: NOW }),
      ).result.current?.humanRemaining,
    ).toBe("Overdue by 25 minutes");
  });

  it("formats day-scale deadlines", () => {
    expect(
      computeSlaCountdown(at(2 * DAY), NOW)?.humanRemaining,
    ).toBe("2 days remaining");
    expect(
      computeSlaCountdown(at(-3 * DAY), NOW)?.humanRemaining,
    ).toBe("Overdue by 3 days");
  });

  it("returns null when there is no deadline", () => {
    expect(computeSlaCountdown(null, NOW)).toBeNull();
    expect(
      renderHook(() => useSlaCountdown(null, { now: NOW })).result.current,
    ).toBeNull();
  });
});
