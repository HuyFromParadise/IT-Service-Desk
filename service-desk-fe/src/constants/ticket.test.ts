import { describe, expect, it } from "vitest";
import {
  SLA_STATUSES,
  SLA_STATUS_META,
  SLA_STATUS_VALUES,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
  type BadgeTone,
} from "./ticket";

describe("ticket statuses", () => {
  it("lists the seven workflow statuses in workflow order plus backend CANCELLED", () => {
    expect([...TICKET_STATUSES]).toEqual([
      "NEW",
      "OPEN",
      "IN_PROGRESS",
      "WAITING_FOR_EMPLOYEE",
      "RESOLVED",
      "CLOSED",
      "REOPENED",
      "CANCELLED",
    ]);
  });

  it("maps every status to the spec tone, a label and an icon", () => {
    const expectedTones: Record<(typeof TICKET_STATUSES)[number], BadgeTone> = {
      NEW: "blue",
      OPEN: "indigo",
      IN_PROGRESS: "orange",
      WAITING_FOR_EMPLOYEE: "yellow",
      RESOLVED: "green",
      CLOSED: "gray",
      REOPENED: "purple",
      CANCELLED: "gray",
    };

    for (const status of TICKET_STATUSES) {
      const meta = TICKET_STATUS_META[status];
      expect(meta.tone).toBe(expectedTones[status]);
      expect(meta.label.trim().length).toBeGreaterThan(0);
      expect(meta.icon.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("ticket priorities", () => {
  it("lists priorities from lowest to highest", () => {
    expect([...TICKET_PRIORITIES]).toEqual(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
  });

  it("maps every priority to the spec tone, a label and an icon", () => {
    const expectedTones: Record<(typeof TICKET_PRIORITIES)[number], BadgeTone> = {
      LOW: "gray",
      MEDIUM: "blue",
      HIGH: "orange",
      CRITICAL: "red",
    };

    for (const priority of TICKET_PRIORITIES) {
      const meta = TICKET_PRIORITY_META[priority];
      expect(meta.tone).toBe(expectedTones[priority]);
      expect(meta.label.trim().length).toBeGreaterThan(0);
      expect(meta.icon.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("SLA statuses", () => {
  it("lists the three SLA states", () => {
    expect([...SLA_STATUSES]).toEqual(["ON_TRACK", "AT_RISK", "BREACHED"]);
  });

  it("maps every SLA state to a tone, label and icon", () => {
    expect(SLA_STATUS_META.ON_TRACK.tone).toBe("green");
    expect(SLA_STATUS_META.AT_RISK.tone).toBe("yellow");
    expect(SLA_STATUS_META.BREACHED.tone).toBe("red");
    expect(SLA_STATUS_META.ON_TRACK.label).toBe("On Track");
    expect(SLA_STATUS_META.AT_RISK.label).toBe("At Risk");
    expect(SLA_STATUS_META.BREACHED.label).toBe("Breached");

    for (const status of SLA_STATUSES) {
      expect(SLA_STATUS_META[status].icon.trim().length).toBeGreaterThan(0);
    }
  });

  it("covers backend MET and N/A values without adding them to filter statuses", () => {
    expect([...SLA_STATUS_VALUES]).toEqual([
      "ON_TRACK",
      "AT_RISK",
      "BREACHED",
      "MET",
      "N/A",
    ]);
    expect(SLA_STATUS_META.MET).toMatchObject({
      label: "Met",
      tone: "green",
    });
    expect(SLA_STATUS_META["N/A"]).toMatchObject({
      label: "N/A",
      tone: "gray",
    });
    for (const status of SLA_STATUS_VALUES) {
      expect(SLA_STATUS_META[status].icon.trim().length).toBeGreaterThan(0);
    }
  });
});
