import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TICKET_DRAFT_KEY,
  clearTicketDraft,
  loadTicketDraft,
  saveTicketDraft,
} from "./draft";
import { EMPTY_TICKET_VALUES, type TicketFormValues } from "./schemas";

const VALUES: TicketFormValues = {
  ...EMPTY_TICKET_VALUES,
  subject: "VPN issue",
  categoryId: "2",
  priority: "HIGH",
  description: "VPN keeps dropping during calls.",
  affectedDevice: "Dell XPS",
  problemStartedAt: "2026-12-18T09:00",
};

describe("ticket draft persistence", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("saves, loads and clears a draft in sessionStorage", () => {
    saveTicketDraft({ step: 2, values: VALUES });

    expect(JSON.parse(sessionStorage.getItem(TICKET_DRAFT_KEY) ?? "")).toMatchObject(
      { version: 1, step: 2 },
    );
    expect(loadTicketDraft()).toEqual({ version: 1, step: 2, values: VALUES });

    clearTicketDraft();
    expect(sessionStorage.getItem(TICKET_DRAFT_KEY)).toBeNull();
    expect(loadTicketDraft()).toBeNull();
  });

  it("returns null for corrupt, wrong-version or malformed drafts", () => {
    sessionStorage.setItem(TICKET_DRAFT_KEY, "{not-json");
    expect(loadTicketDraft()).toBeNull();

    sessionStorage.setItem(
      TICKET_DRAFT_KEY,
      JSON.stringify({ version: 2, step: 1, values: VALUES }),
    );
    expect(loadTicketDraft()).toBeNull();

    sessionStorage.setItem(
      TICKET_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        step: 99,
        values: { ...VALUES, priority: "URGENT" },
      }),
    );
    expect(loadTicketDraft()).toBeNull();
  });

  it("fills defaults for missing fields and ignores unknown fields", () => {
    sessionStorage.setItem(
      TICKET_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        step: 3,
        values: { subject: "Only subject", extra: "ignored" },
      }),
    );

    expect(loadTicketDraft()).toEqual({
      version: 1,
      step: 3,
      values: { ...EMPTY_TICKET_VALUES, subject: "Only subject" },
    });
  });

  it("swallows storage failures", () => {
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota exceeded");
      });

    expect(() => saveTicketDraft({ step: 1, values: VALUES })).not.toThrow();
    setItem.mockRestore();

    const removeItem = vi
      .spyOn(Storage.prototype, "removeItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    expect(() => clearTicketDraft()).not.toThrow();
    removeItem.mockRestore();
  });
});
