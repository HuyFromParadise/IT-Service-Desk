"use client";

import * as React from "react";
import type { SlaStatus } from "@/constants/ticket";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export interface SlaCountdown {
  state: SlaStatus;
  humanRemaining: string;
  /** Positive while time remains, 0 at the deadline, negative once overdue. */
  msRemaining: number;
}

export interface SlaCountdownOptions {
  /** Fixed clock for tests and server-rendered snapshots. */
  now?: Date;
  /** Minutes before the deadline at which a ticket becomes at risk. */
  atRiskMinutes?: number;
  /** Client refresh cadence while using the live clock. */
  tickMs?: number;
}

function plural(value: number, unit: string): string {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

function formatRemaining(ms: number): string {
  if (ms >= DAY_MS) return `${plural(Math.floor(ms / DAY_MS), "day")} remaining`;
  if (ms >= HOUR_MS) return `${plural(Math.floor(ms / HOUR_MS), "hour")} remaining`;
  if (ms >= MINUTE_MS) {
    return `${plural(Math.floor(ms / MINUTE_MS), "minute")} remaining`;
  }
  return "Less than a minute remaining";
}

function formatOverdue(ms: number): string {
  if (ms >= DAY_MS) return `Overdue by ${plural(Math.floor(ms / DAY_MS), "day")}`;
  if (ms >= HOUR_MS) return `Overdue by ${plural(Math.floor(ms / HOUR_MS), "hour")}`;
  if (ms >= MINUTE_MS) {
    return `Overdue by ${plural(Math.floor(ms / MINUTE_MS), "minute")}`;
  }
  return "Overdue by less than a minute";
}

export function computeSlaCountdown(
  dueAt: Date | string | null | undefined,
  now: Date,
  atRiskMinutes = 60,
): SlaCountdown | null {
  if (!dueAt) return null;
  const due = typeof dueAt === "string" ? new Date(dueAt) : dueAt;
  if (Number.isNaN(due.getTime())) return null;

  const msRemaining = due.getTime() - now.getTime();
  if (msRemaining <= 0) {
    return {
      state: "BREACHED",
      humanRemaining: formatOverdue(-msRemaining),
      msRemaining,
    };
  }

  return {
    state: msRemaining <= atRiskMinutes * MINUTE_MS ? "AT_RISK" : "ON_TRACK",
    humanRemaining: formatRemaining(msRemaining),
    msRemaining,
  };
}

/** Live SLA countdown; pass `now` to freeze the clock in tests. */
export function useSlaCountdown(
  dueAt: Date | string | null | undefined,
  options: SlaCountdownOptions = {},
): SlaCountdown | null {
  const { now: fixedNow, atRiskMinutes = 60, tickMs = 30_000 } = options;
  const [tickNow, setTickNow] = React.useState(() => new Date());

  React.useEffect(() => {
    if (fixedNow) return;
    const timer = setInterval(() => setTickNow(new Date()), tickMs);
    return () => clearInterval(timer);
  }, [fixedNow, tickMs]);

  const now = fixedNow ?? tickNow;

  return React.useMemo(
    () => computeSlaCountdown(dueAt, now, atRiskMinutes),
    [dueAt, now, atRiskMinutes],
  );
}
