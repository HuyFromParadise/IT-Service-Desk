import { describe, expect, it } from "vitest";
import {
  DEFAULT_SYSTEM_SETTINGS,
  MAX_LOGO_BYTES,
  NOTIFICATION_TEMPLATES,
  SECURITY_SERVER_DEFAULTS,
  firstInvalidSettingsSection,
  formatTicketNumberPreview,
  getChangedSettingsSections,
  getSettingsErrorCount,
  hasSettingsErrors,
  isValidTicketPrefix,
  normalizeTicketPrefix,
  settingsEqual,
  validateLogoFile,
  validateSystemSettings,
} from "./model";

describe("admin settings model", () => {
  it("provides valid defaults for all four sections", () => {
    const errors = validateSystemSettings(DEFAULT_SYSTEM_SETTINGS);

    expect(hasSettingsErrors(errors)).toBe(false);
    expect(firstInvalidSettingsSection(errors)).toBeNull();
    expect(getSettingsErrorCount(errors)).toBe(0);
    expect(DEFAULT_SYSTEM_SETTINGS.general.appName).toBe("IT Service Desk");
    expect(DEFAULT_SYSTEM_SETTINGS.ticket.prefix).toBe("TKT");
    expect(DEFAULT_SYSTEM_SETTINGS.security.passwordMinLength).toBe("8");
  });

  it("validates general settings per field", () => {
    const errors = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      general: {
        ...DEFAULT_SYSTEM_SETTINGS.general,
        appName: " ",
        companyName: "A",
        logoDataUrl: "not-an-image",
        timezone: "Mars/Olympus",
        language: "zz",
      },
    });

    expect(errors.general.appName).toMatch(/required/i);
    expect(errors.general.companyName).toMatch(/at least 2/i);
    expect(errors.general.logoDataUrl).toMatch(/PNG, JPG, or WebP/i);
    expect(errors.general.timezone).toMatch(/valid timezone/i);
    expect(errors.general.language).toMatch(/valid language/i);
    expect(firstInvalidSettingsSection(errors)).toBe("general");
  });

  it("validates ticket prefix, category and reopen rules", () => {
    const errors = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      ticket: {
        ...DEFAULT_SYSTEM_SETTINGS.ticket,
        prefix: "1BAD!",
        defaultPriority: "URGENT" as never,
        defaultCategoryId: "-5",
        reopenEnabled: true,
        reopenWindowDays: "31",
      },
    });

    expect(errors.ticket.prefix).toMatch(/2-6 uppercase/i);
    expect(errors.ticket.defaultPriority).toMatch(/valid priority/i);
    expect(errors.ticket.defaultCategoryId).toMatch(/valid category/i);
    expect(errors.ticket.reopenWindowDays).toMatch(/between 1 and 30/i);
    expect(firstInvalidSettingsSection(errors)).toBe("ticket");
  });

  it("rejects an inactive default category when active categories are supplied", () => {
    const settings = {
      ...structuredClone(DEFAULT_SYSTEM_SETTINGS),
      ticket: {
        ...DEFAULT_SYSTEM_SETTINGS.ticket,
        defaultCategoryId: "5",
      },
    };

    expect(
      validateSystemSettings(settings, { activeCategoryIds: [3, 4] }).ticket
        .defaultCategoryId,
    ).toMatch(/no longer active/i);
    expect(
      validateSystemSettings(settings, { activeCategoryIds: [3, 4, 5] }).ticket
        .defaultCategoryId,
    ).toBeUndefined();
  });

  it("ignores the reopen window when reopening is disabled", () => {
    const errors = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      ticket: {
        ...DEFAULT_SYSTEM_SETTINGS.ticket,
        reopenEnabled: false,
        reopenWindowDays: "0",
      },
    });

    expect(errors.ticket.reopenWindowDays).toBeUndefined();
    expect(hasSettingsErrors(errors)).toBe(false);
  });

  it("validates security policy ranges", () => {
    const errors = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      security: {
        sessionTimeoutMinutes: "4",
        passwordMinLength: "7",
        passwordExpiryDays: "366",
        maxLoginAttempts: "11",
        lockoutDurationMinutes: "4",
      },
    });

    expect(errors.security.sessionTimeoutMinutes).toMatch(/between 5 and 480/i);
    expect(errors.security.passwordMinLength).toMatch(/between 8 and 128/i);
    expect(errors.security.passwordExpiryDays).toMatch(/between 0 and 365/i);
    expect(errors.security.maxLoginAttempts).toMatch(/between 3 and 10/i);
    expect(errors.security.lockoutDurationMinutes).toMatch(
      /between 5 and 1440/i,
    );
    expect(getSettingsErrorCount(errors)).toBe(5);
    expect(firstInvalidSettingsSection(errors)).toBe("security");
  });

  it("treats blank and non-numeric security fields as invalid", () => {
    const errors = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      security: {
        sessionTimeoutMinutes: "",
        passwordMinLength: "abc",
        passwordExpiryDays: "1.5",
        maxLoginAttempts: "5e2",
        lockoutDurationMinutes: " 30 ",
      },
    });

    expect(errors.security.sessionTimeoutMinutes).toBeDefined();
    expect(errors.security.passwordMinLength).toBeDefined();
    expect(errors.security.passwordExpiryDays).toBeDefined();
    expect(errors.security.maxLoginAttempts).toBeDefined();
    expect(errors.security.lockoutDurationMinutes).toBeUndefined();
  });

  it("normalizes and validates ticket prefixes", () => {
    expect(normalizeTicketPrefix(" sd ")).toBe("SD");
    expect(isValidTicketPrefix("SD")).toBe(true);
    expect(isValidTicketPrefix("help2desk")).toBe(false);
    expect(isValidTicketPrefix("S")).toBe(false);
    expect(isValidTicketPrefix("2SD")).toBe(false);
    expect(isValidTicketPrefix("SD-1")).toBe(false);
  });

  it("formats the ticket number preview with the local date", () => {
    expect(formatTicketNumberPreview("sd", new Date(2026, 11, 20))).toBe(
      "SD-20261220-A1B2C",
    );
    expect(formatTicketNumberPreview("HELP2", new Date(2027, 0, 5))).toBe(
      "HELP2-20270105-A1B2C",
    );
  });

  it("validates logo files by type and size", () => {
    expect(validateLogoFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateLogoFile({ type: "image/gif", size: 1024 })).toMatch(
      /PNG, JPG, or WebP/i,
    );
    expect(
      validateLogoFile({ type: "image/jpeg", size: MAX_LOGO_BYTES + 1 }),
    ).toMatch(/256 KB/i);
  });

  it("detects equal settings and changed sections", () => {
    const same = structuredClone(DEFAULT_SYSTEM_SETTINGS);
    expect(settingsEqual(DEFAULT_SYSTEM_SETTINGS, same)).toBe(true);
    expect(getChangedSettingsSections(DEFAULT_SYSTEM_SETTINGS, same)).toEqual(
      [],
    );

    const changed = structuredClone(DEFAULT_SYSTEM_SETTINGS);
    changed.general.appName = "Desk";
    changed.security.maxLoginAttempts = "4";

    expect(settingsEqual(DEFAULT_SYSTEM_SETTINGS, changed)).toBe(false);
    expect(
      getChangedSettingsSections(DEFAULT_SYSTEM_SETTINGS, changed),
    ).toEqual(["general", "security"]);
  });

  it("exposes read-only notification templates and server security facts", () => {
    expect(NOTIFICATION_TEMPLATES.map((template) => template.type)).toEqual([
      "TICKET_CREATED",
      "TICKET_ASSIGNED",
      "STATUS_CHANGED",
      "COMMENT_ADDED",
      "SLA_WARNING",
      "SLA_BREACHED",
    ]);
    expect(
      NOTIFICATION_TEMPLATES.every(
        (template) =>
          template.readOnly &&
          template.channels.length > 0 &&
          template.description.length > 0,
      ),
    ).toBe(true);
    expect(SECURITY_SERVER_DEFAULTS.length).toBeGreaterThanOrEqual(3);
    expect(
      SECURITY_SERVER_DEFAULTS.every((fact) => fact.value.trim().length > 0),
    ).toBe(true);
  });
});
