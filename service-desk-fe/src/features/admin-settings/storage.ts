import {
  DEFAULT_SYSTEM_SETTINGS,
  isValidLanguage,
  isValidLogoDataUrl,
  isValidTicketPrefix,
  isValidTimeZone,
  normalizeTicketPrefix,
  parsePositiveInteger,
  SECURITY_FIELD_RULES,
  type SecuritySettings,
  type SystemSettings,
} from "./model";
import { TICKET_PRIORITIES } from "@/constants/ticket";

export const SYSTEM_SETTINGS_STORAGE_KEY =
  "servicedesk.admin-settings.v1";

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const listeners = new Set<() => void>();
let storageListenerAttached = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== null && event.key !== SYSTEM_SETTINGS_STORAGE_KEY) return;
  notify();
}

export function subscribeToSystemSettings(
  listener: () => void,
): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined" && !storageListenerAttached) {
    window.addEventListener("storage", handleStorageEvent);
    storageListenerAttached = true;
  }
  return () => {
    listeners.delete(listener);
    if (
      typeof window !== "undefined" &&
      listeners.size === 0 &&
      storageListenerAttached
    ) {
      window.removeEventListener("storage", handleStorageEvent);
      storageListenerAttached = false;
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

function readRaw(storage: StorageLike | null): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(SYSTEM_SETTINGS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textOr(
  value: unknown,
  fallback: string,
  isValid: (text: string) => boolean,
): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed && isValid(trimmed) ? trimmed : fallback;
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function numericTextOr(
  value: unknown,
  min: number,
  max: number,
  fallback: string,
): string {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  return parsePositiveInteger(value, min, max) ?? fallback;
}

function categoryIdOr(value: unknown, fallback: string): string {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? String(value) : fallback;
  }
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return /^[1-9]\d*$/.test(trimmed) ? trimmed : fallback;
}

function cloneDefaults(): SystemSettings {
  return {
    general: { ...DEFAULT_SYSTEM_SETTINGS.general },
    ticket: { ...DEFAULT_SYSTEM_SETTINGS.ticket },
    notification: { ...DEFAULT_SYSTEM_SETTINGS.notification },
    security: { ...DEFAULT_SYSTEM_SETTINGS.security },
  };
}

/**
 * Parse browser-local settings safely, falling back per field when the stored
 * payload is corrupt. Only whitelisted, non-secret settings fields survive.
 */
export function parseSystemSettings(raw: string | null): SystemSettings {
  const defaults = cloneDefaults();
  if (!raw) return defaults;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (!isRecord(value)) return defaults;

  const general = isRecord(value.general) ? value.general : {};
  const ticket = isRecord(value.ticket) ? value.ticket : {};
  const notification = isRecord(value.notification) ? value.notification : {};
  const security = isRecord(value.security) ? value.security : {};

  const logo =
    typeof general.logoDataUrl === "string" &&
    general.logoDataUrl &&
    isValidLogoDataUrl(general.logoDataUrl)
      ? general.logoDataUrl
      : "";

  const priority =
    typeof ticket.defaultPriority === "string" &&
    (TICKET_PRIORITIES as readonly string[]).includes(
      ticket.defaultPriority,
    )
      ? (ticket.defaultPriority as SystemSettings["ticket"]["defaultPriority"])
      : defaults.ticket.defaultPriority;

  const rawPrefix =
    typeof ticket.prefix === "string"
      ? normalizeTicketPrefix(ticket.prefix)
      : defaults.ticket.prefix;

  const securityValues = {} as SecuritySettings;
  for (const rule of SECURITY_FIELD_RULES) {
    securityValues[rule.key] = numericTextOr(
      security[rule.key],
      rule.min,
      rule.max,
      defaults.security[rule.key],
    );
  }

  return {
    general: {
      appName: textOr(
        general.appName,
        defaults.general.appName,
        (text) => text.length >= 2 && text.length <= 60,
      ),
      companyName: textOr(
        general.companyName,
        defaults.general.companyName,
        (text) => text.length >= 2 && text.length <= 100,
      ),
      logoDataUrl: logo,
      timezone: textOr(
        general.timezone,
        defaults.general.timezone,
        isValidTimeZone,
      ),
      language: textOr(
        general.language,
        defaults.general.language,
        isValidLanguage,
      ),
    },
    ticket: {
      prefix: isValidTicketPrefix(rawPrefix)
        ? rawPrefix
        : defaults.ticket.prefix,
      defaultPriority: priority,
      defaultCategoryId: categoryIdOr(
        ticket.defaultCategoryId,
        defaults.ticket.defaultCategoryId,
      ),
      reopenEnabled: boolOr(
        ticket.reopenEnabled,
        defaults.ticket.reopenEnabled,
      ),
      reopenWindowDays: numericTextOr(
        ticket.reopenWindowDays,
        1,
        30,
        defaults.ticket.reopenWindowDays,
      ),
    },
    notification: {
      emailEnabled: boolOr(
        notification.emailEnabled,
        defaults.notification.emailEnabled,
      ),
      inAppEnabled: boolOr(
        notification.inAppEnabled,
        defaults.notification.inAppEnabled,
      ),
      slaAlertsEnabled: boolOr(
        notification.slaAlertsEnabled,
        defaults.notification.slaAlertsEnabled,
      ),
    },
    security: securityValues,
  };
}

export function readSystemSettings(
  storage: StorageLike | null = defaultStorage(),
): SystemSettings {
  return parseSystemSettings(readRaw(storage));
}

export function writeSystemSettings(
  settings: SystemSettings,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  // Round-trip through the safe parser so unknown keys (for example a token
  // accidentally attached to the object) can never be persisted.
  const safe = parseSystemSettings(JSON.stringify(settings));
  try {
    storage.setItem(SYSTEM_SETTINGS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    return false;
  }
  notify();
  return true;
}

let cachedRaw: string | null | undefined;
let cachedSnapshot: SystemSettings = cloneDefaults();

/** Stable snapshot for `useSyncExternalStore`. */
export function getSystemSettingsSnapshot(): SystemSettings {
  const raw = readRaw(defaultStorage());
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSnapshot = parseSystemSettings(raw);
  }
  return cachedSnapshot;
}

export function getServerSystemSettingsSnapshot(): SystemSettings {
  return DEFAULT_SYSTEM_SETTINGS;
}
