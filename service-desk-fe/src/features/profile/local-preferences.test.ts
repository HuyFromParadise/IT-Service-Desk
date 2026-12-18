import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACCOUNT_PREFERENCES,
  readAccountPreferences,
  readProfileAvatar,
  readProfilePhone,
  removeProfileAvatar,
  writeAccountPreferences,
  writeProfileAvatar,
  writeProfilePhone,
  type StorageLike,
} from "./local-preferences";

function memoryStorage(): StorageLike & { dump(): Map<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => map,
  };
}

describe("profile local preferences", () => {
  it("stores phone and avatar per user", () => {
    const storage = memoryStorage();

    expect(readProfilePhone(11, storage)).toBe("");
    writeProfilePhone(11, "+1 555 010 9999", storage);
    writeProfilePhone(12, "+1 555 010 8888", storage);
    expect(readProfilePhone(11, storage)).toBe("+1 555 010 9999");
    expect(readProfilePhone(12, storage)).toBe("+1 555 010 8888");

    expect(readProfileAvatar(11, storage)).toBeNull();
    writeProfileAvatar(11, "data:image/png;base64,AAAA", storage);
    expect(readProfileAvatar(11, storage)).toBe("data:image/png;base64,AAAA");
    removeProfileAvatar(11, storage);
    expect(readProfileAvatar(11, storage)).toBeNull();
  });

  it("persists account preferences and merges partial saved values", () => {
    const storage = memoryStorage();

    expect(readAccountPreferences(11, storage)).toEqual(
      DEFAULT_ACCOUNT_PREFERENCES,
    );

    writeAccountPreferences(
      11,
      { ...DEFAULT_ACCOUNT_PREFERENCES, emailNotifications: false },
      storage,
    );
    expect(readAccountPreferences(11, storage)).toEqual({
      ...DEFAULT_ACCOUNT_PREFERENCES,
      emailNotifications: false,
    });

    storage.setItem(
      "sd:account:11:preferences",
      JSON.stringify({ slaAlerts: false, emailNotifications: "nope" }),
    );
    expect(readAccountPreferences(11, storage)).toEqual({
      ...DEFAULT_ACCOUNT_PREFERENCES,
      slaAlerts: false,
    });
  });

  it("falls back to defaults when storage is unavailable or corrupted", () => {
    expect(readProfilePhone(11, null)).toBe("");
    expect(readProfileAvatar(11, null)).toBeNull();
    expect(readAccountPreferences(11, null)).toEqual(
      DEFAULT_ACCOUNT_PREFERENCES,
    );
    expect(() => writeProfilePhone(11, "123", null)).not.toThrow();

    const storage = memoryStorage();
    storage.setItem("sd:account:11:preferences", "{not json");
    expect(readAccountPreferences(11, storage)).toEqual(
      DEFAULT_ACCOUNT_PREFERENCES,
    );

    const failing: StorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readProfilePhone(11, failing)).toBe("");
    expect(readAccountPreferences(11, failing)).toEqual(
      DEFAULT_ACCOUNT_PREFERENCES,
    );
    expect(() => writeProfilePhone(11, "123", failing)).not.toThrow();
  });
});
