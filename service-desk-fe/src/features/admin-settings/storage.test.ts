import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettings } from "./model";
import {
  SYSTEM_SETTINGS_STORAGE_KEY,
  getSystemSettingsSnapshot,
  parseSystemSettings,
  readSystemSettings,
  subscribeToSystemSettings,
  writeSystemSettings,
  type StorageLike,
} from "./storage";

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe("admin settings storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("returns defaults when reading storage throws", () => {
    const failing: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };

    expect(readSystemSettings(failing)).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it("ignores unrelated cross-tab storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToSystemSettings(listener);

    window.dispatchEvent(
      new StorageEvent("storage", { key: "unrelated-key", newValue: "1" }),
    );
    expect(listener).not.toHaveBeenCalled();

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: SYSTEM_SETTINGS_STORAGE_KEY,
        newValue: null,
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it("returns defaults when storage is empty or corrupt", () => {
    expect(readSystemSettings(memoryStorage())).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(parseSystemSettings("{not-json")).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(parseSystemSettings("[]")).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(parseSystemSettings(null)).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it("round-trips settings through the versioned storage key", () => {
    const storage = memoryStorage();
    const settings: SystemSettings = {
      ...structuredClone(DEFAULT_SYSTEM_SETTINGS),
      general: {
        ...DEFAULT_SYSTEM_SETTINGS.general,
        appName: "Corp Desk",
        companyName: "Corp",
        logoDataUrl: "data:image/png;base64,AAAA",
        timezone: "UTC",
        language: "vi",
      },
      ticket: {
        ...DEFAULT_SYSTEM_SETTINGS.ticket,
        prefix: "HELP",
        defaultPriority: "HIGH",
        defaultCategoryId: "3",
        reopenEnabled: false,
        reopenWindowDays: "14",
      },
      security: {
        ...DEFAULT_SYSTEM_SETTINGS.security,
        sessionTimeoutMinutes: "60",
      },
    };

    expect(writeSystemSettings(settings, storage)).toBe(true);
    expect(readSystemSettings(storage)).toEqual(settings);

    const raw = storage.getItem(SYSTEM_SETTINGS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(raw).not.toMatch(/passwordValue|accessToken|refreshToken|jwt/i);
  });

  it("sanitizes invalid persisted values back to safe defaults", () => {
    const corrupted = JSON.stringify({
      general: {
        appName: "",
        companyName: 12,
        logoDataUrl: "javascript:alert(1)",
        timezone: "Invalid/Zone",
        language: "xx",
      },
      ticket: {
        prefix: "bad prefix",
        defaultPriority: "URGENT",
        defaultCategoryId: "-1",
        reopenEnabled: "yes",
        reopenWindowDays: "999",
      },
      notification: {
        emailEnabled: false,
        inAppEnabled: "nope",
      },
      security: {
        sessionTimeoutMinutes: "1",
        passwordMinLength: "2",
        passwordExpiryDays: "1000",
        maxLoginAttempts: "99",
        lockoutDurationMinutes: "0",
      },
    });

    const parsed = parseSystemSettings(corrupted);

    expect(parsed.general).toEqual(DEFAULT_SYSTEM_SETTINGS.general);
    expect(parsed.ticket).toEqual(DEFAULT_SYSTEM_SETTINGS.ticket);
    expect(parsed.notification).toEqual({
      ...DEFAULT_SYSTEM_SETTINGS.notification,
      emailEnabled: false,
    });
    expect(parsed.security).toEqual(DEFAULT_SYSTEM_SETTINGS.security);
  });

  it("accepts numeric values for numeric fields when reading storage", () => {
    const parsed = parseSystemSettings(
      JSON.stringify({
        ticket: { reopenWindowDays: 14, defaultCategoryId: 4 },
        security: { sessionTimeoutMinutes: 45 },
      }),
    );

    expect(parsed.ticket.reopenWindowDays).toBe("14");
    expect(parsed.ticket.defaultCategoryId).toBe("4");
    expect(parsed.security.sessionTimeoutMinutes).toBe("45");
  });

  it("returns false and keeps prior snapshot when storage writes fail", () => {
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => undefined,
    };

    expect(writeSystemSettings(DEFAULT_SYSTEM_SETTINGS, failing)).toBe(false);
    expect(getSystemSettingsSnapshot()).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it("notifies subscribers and returns a stable snapshot until storage changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToSystemSettings(listener);

    const initial = getSystemSettingsSnapshot();
    expect(getSystemSettingsSnapshot()).toBe(initial);

    const next: SystemSettings = {
      ...structuredClone(DEFAULT_SYSTEM_SETTINGS),
      general: {
        ...DEFAULT_SYSTEM_SETTINGS.general,
        appName: "Updated Desk",
      },
    };
    expect(writeSystemSettings(next)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    const updated = getSystemSettingsSnapshot();
    expect(updated.general.appName).toBe("Updated Desk");
    expect(getSystemSettingsSnapshot()).toBe(updated);

    unsubscribe();
    writeSystemSettings(DEFAULT_SYSTEM_SETTINGS);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
