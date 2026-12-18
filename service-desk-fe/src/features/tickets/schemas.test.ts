import { describe, expect, it } from "vitest";
import {
  EMPTY_TICKET_VALUES,
  basicInfoSchema,
  buildTicketDescription,
  detailsSchema,
  ticketFormSchema,
  toCreateTicketRequest,
  type TicketFormValues,
} from "./schemas";

function validValues(
  overrides: Partial<TicketFormValues> = {},
): TicketFormValues {
  return {
    ...EMPTY_TICKET_VALUES,
    subject: "VPN disconnects every 10 minutes",
    categoryId: "3",
    priority: "MEDIUM",
    description: "The corporate VPN drops every ten minutes on Windows 11.",
    problemStartedAt: "2026-12-18T09:00",
    ...overrides,
  };
}

describe("basicInfoSchema", () => {
  it("accepts a complete basic information step", () => {
    const result = basicInfoSchema.safeParse(validValues());
    expect(result.success).toBe(true);
  });

  it("reports required field errors for an empty basic step", () => {
    const result = basicInfoSchema.safeParse(EMPTY_TICKET_VALUES);
    expect(result.success).toBe(false);
    if (result.success) return;
    const errors = result.error.flatten().fieldErrors;
    expect(errors.subject).toEqual(["Subject is required"]);
    expect(errors.categoryId).toEqual(["Select a category"]);
    expect(errors.description).toEqual([
      "Describe the issue in at least 10 characters",
    ]);
  });

  it("rejects too-long subjects and invalid categories", () => {
    expect(
      basicInfoSchema.safeParse(
        validValues({ subject: "x".repeat(201) }),
      ).success,
    ).toBe(false);
    expect(
      basicInfoSchema.safeParse(validValues({ categoryId: "abc" })).success,
    ).toBe(false);
  });
});

describe("detailsSchema", () => {
  it("requires a valid problem start date and accepts optional details", () => {
    expect(
      detailsSchema.safeParse(validValues({ problemStartedAt: "" })).success,
    ).toBe(false);
    expect(
      detailsSchema.safeParse(
        validValues({ problemStartedAt: "not-a-date" }),
      ).success,
    ).toBe(false);

    const result = detailsSchema.safeParse(
      validValues({
        affectedDevice: "Dell Latitude 7440",
        operatingSystem: "Windows 11",
        location: "Floor 3, Desk 14",
        affectedUsers: "4",
      }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects non-positive or non-numeric affected user counts", () => {
    for (const value of ["0", "-2", "1.5", "many"]) {
      expect(
        detailsSchema.safeParse(validValues({ affectedUsers: value })).success,
      ).toBe(false);
    }
    expect(
      detailsSchema.safeParse(validValues({ affectedUsers: "" })).success,
    ).toBe(true);
  });
});

describe("ticketFormSchema", () => {
  it("validates both steps together", () => {
    expect(ticketFormSchema.safeParse(validValues()).success).toBe(true);
  });
});

describe("buildTicketDescription", () => {
  it("appends provided problem details to the description", () => {
    expect(
      buildTicketDescription(
        validValues({
          affectedDevice: " Dell Latitude 7440 ",
          operatingSystem: "Windows 11",
          location: "Floor 3, Desk 14",
          affectedUsers: "4",
        }),
      ),
    ).toBe(
      [
        "The corporate VPN drops every ten minutes on Windows 11.",
        "",
        "--- Problem details ---",
        "Affected device or asset: Dell Latitude 7440",
        "Operating system: Windows 11",
        "Location: Floor 3, Desk 14",
        "Problem started: 2026-12-18 09:00",
        "Number of affected users: 4",
      ].join("\n"),
    );
  });

  it("omits optional details that were left empty", () => {
    expect(buildTicketDescription(validValues())).toBe(
      [
        "The corporate VPN drops every ten minutes on Windows 11.",
        "",
        "--- Problem details ---",
        "Problem started: 2026-12-18 09:00",
      ].join("\n"),
    );
  });
});

describe("toCreateTicketRequest", () => {
  it("maps trimmed subject, numeric category and priority", () => {
    expect(
      toCreateTicketRequest(
        validValues({
          subject: "  VPN disconnects  ",
          categoryId: "7",
          priority: "HIGH",
          affectedDevice: "ThinkPad",
        }),
      ),
    ).toEqual({
      title: "VPN disconnects",
      description: [
        "The corporate VPN drops every ten minutes on Windows 11.",
        "",
        "--- Problem details ---",
        "Affected device or asset: ThinkPad",
        "Problem started: 2026-12-18 09:00",
      ].join("\n"),
      categoryId: 7,
      priority: "HIGH",
    });
  });
});
