import { avatarKey, phoneKey, preferencesKey } from "./keys";

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface AccountPreferences {
  emailNotifications: boolean;
  inAppNotifications: boolean;
  ticketUpdates: boolean;
  slaAlerts: boolean;
}

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
  emailNotifications: true,
  inAppNotifications: true,
  ticketUpdates: true,
  slaAlerts: true,
};

const listeners = new Set<() => void>();

function notifyLocalPreferenceListeners(): void {
  for (const listener of listeners) listener();
}

function handleStorageEvent(): void {
  notifyLocalPreferenceListeners();
}

/** Subscribe to local profile/account preference changes and cross-tab writes. */
export function subscribeToLocalPreferences(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: StorageLike | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
    notifyLocalPreferenceListeners();
  } catch {
    // Quota or privacy-mode failures must not break the profile form.
  }
}

function remove(storage: StorageLike | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
    notifyLocalPreferenceListeners();
  } catch {
    // Ignore storage failures.
  }
}

/** Read a raw value from the browser's local preference storage. */
export function readLocalPreference(key: string): string | null {
  return read(defaultStorage(), key);
}

/** Write a raw preference value; `null` removes the key. */
export function writeLocalPreference(key: string, value: string | null): void {
  const storage = defaultStorage();
  if (value === null) remove(storage, key);
  else write(storage, key, value);
}

export function readProfilePhone(
  userId: number,
  storage: StorageLike | null = defaultStorage(),
): string {
  return read(storage, phoneKey(userId)) ?? "";
}

export function writeProfilePhone(
  userId: number,
  phone: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  write(storage, phoneKey(userId), phone);
}

export function readProfileAvatar(
  userId: number,
  storage: StorageLike | null = defaultStorage(),
): string | null {
  const value = read(storage, avatarKey(userId));
  return value ? value : null;
}

export function writeProfileAvatar(
  userId: number,
  dataUrl: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  write(storage, avatarKey(userId), dataUrl);
}

export function removeProfileAvatar(
  userId: number,
  storage: StorageLike | null = defaultStorage(),
): void {
  remove(storage, avatarKey(userId));
}

export function parseAccountPreferences(
  raw: string | null,
): AccountPreferences {
  if (!raw) return { ...DEFAULT_ACCOUNT_PREFERENCES };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_ACCOUNT_PREFERENCES };
    }
    const record = parsed as Record<string, unknown>;
    const merged = { ...DEFAULT_ACCOUNT_PREFERENCES };
    for (const key of Object.keys(
      DEFAULT_ACCOUNT_PREFERENCES,
    ) as (keyof AccountPreferences)[]) {
      if (typeof record[key] === "boolean") merged[key] = record[key];
    }
    return merged;
  } catch {
    return { ...DEFAULT_ACCOUNT_PREFERENCES };
  }
}

export function readAccountPreferences(
  userId: number,
  storage: StorageLike | null = defaultStorage(),
): AccountPreferences {
  return parseAccountPreferences(read(storage, preferencesKey(userId)));
}

export function writeAccountPreferences(
  userId: number,
  preferences: AccountPreferences,
  storage: StorageLike | null = defaultStorage(),
): void {
  write(storage, preferencesKey(userId), JSON.stringify(preferences));
}
