import {
  TICKET_PRIORITIES,
  type TicketPriority,
} from "@/constants/ticket";

export type SettingsTab = "general" | "ticket" | "notification" | "security";

export const SETTINGS_TABS: ReadonlyArray<{
  id: SettingsTab;
  label: string;
}> = [
  { id: "general", label: "General" },
  { id: "ticket", label: "Ticket" },
  { id: "notification", label: "Notification" },
  { id: "security", label: "Security" },
];

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Ho_Chi_Minh", label: "Asia/Ho_Chi_Minh" },
  { value: "UTC", label: "UTC" },
  { value: "Asia/Singapore", label: "Asia/Singapore" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo" },
  { value: "Europe/London", label: "Europe/London" },
  { value: "America/New_York", label: "America/New_York" },
] as const;

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "vi", label: "Tiếng Việt" },
] as const;

export interface GeneralSettings {
  appName: string;
  companyName: string;
  logoDataUrl: string;
  timezone: string;
  language: string;
}

export interface TicketSettings {
  prefix: string;
  defaultPriority: TicketPriority;
  defaultCategoryId: string;
  reopenEnabled: boolean;
  reopenWindowDays: string;
}

export interface NotificationSettings {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  slaAlertsEnabled: boolean;
}

export interface SecuritySettings {
  sessionTimeoutMinutes: string;
  passwordMinLength: string;
  passwordExpiryDays: string;
  maxLoginAttempts: string;
  lockoutDurationMinutes: string;
}

export interface SystemSettings {
  general: GeneralSettings;
  ticket: TicketSettings;
  notification: NotificationSettings;
  security: SecuritySettings;
}

export interface SettingsErrors {
  general: Partial<Record<keyof GeneralSettings, string>>;
  ticket: Partial<Record<keyof TicketSettings, string>>;
  notification: Partial<Record<keyof NotificationSettings, string>>;
  security: Partial<Record<keyof SecuritySettings, string>>;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  general: {
    appName: "IT Service Desk",
    companyName: "Corporation",
    logoDataUrl: "",
    timezone: "Asia/Ho_Chi_Minh",
    language: "en",
  },
  ticket: {
    prefix: "TKT",
    defaultPriority: "MEDIUM",
    defaultCategoryId: "",
    reopenEnabled: true,
    reopenWindowDays: "7",
  },
  notification: {
    emailEnabled: true,
    inAppEnabled: true,
    slaAlertsEnabled: true,
  },
  security: {
    sessionTimeoutMinutes: "30",
    passwordMinLength: "8",
    passwordExpiryDays: "90",
    maxLoginAttempts: "5",
    lockoutDurationMinutes: "30",
  },
};

export const MAX_LOGO_BYTES = 256 * 1024;
const MAX_LOGO_DATA_URL_LENGTH = 512 * 1024;
const LOGO_DATA_URL_PATTERN =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const TICKET_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{1,5}$/;
const TICKET_PREVIEW_SAMPLE = "A1B2C";

export interface NotificationTemplate {
  type:
    | "TICKET_CREATED"
    | "TICKET_ASSIGNED"
    | "STATUS_CHANGED"
    | "COMMENT_ADDED"
    | "SLA_WARNING"
    | "SLA_BREACHED";
  name: string;
  description: string;
  channels: readonly string[];
  readOnly: true;
}

export const NOTIFICATION_TEMPLATES: readonly NotificationTemplate[] = [
  {
    type: "TICKET_CREATED",
    name: "Ticket created",
    description:
      "Alerts managers and department agents when a new ticket is submitted.",
    channels: ["In-app"],
    readOnly: true,
  },
  {
    type: "TICKET_ASSIGNED",
    name: "Ticket assigned",
    description: "Notifies an agent when a ticket is assigned to them.",
    channels: ["In-app"],
    readOnly: true,
  },
  {
    type: "STATUS_CHANGED",
    name: "Status changed",
    description:
      "Tells the ticket creator and assignee when the workflow status changes.",
    channels: ["In-app"],
    readOnly: true,
  },
  {
    type: "COMMENT_ADDED",
    name: "Comment added",
    description:
      "Notifies participants when a new public reply or internal note is added.",
    channels: ["In-app"],
    readOnly: true,
  },
  {
    type: "SLA_WARNING",
    name: "SLA warning",
    description:
      "Warns the assignee when an open ticket is approaching its SLA deadline.",
    channels: ["In-app"],
    readOnly: true,
  },
  {
    type: "SLA_BREACHED",
    name: "SLA breached",
    description:
      "Escalates a breached SLA to the assignee and managers.",
    channels: ["In-app"],
    readOnly: true,
  },
];

/**
 * Read-only facts enforced by the current backend configuration. These are
 * shown as reference so local policy drafts are not mistaken for live server
 * values. No secret values or credentials are exposed here.
 */
export interface SecurityFieldRule {
  key: keyof SecuritySettings;
  label: string;
  errorLabel: string;
  min: number;
  max: number;
  hint?: string;
}

/** Single source of truth for security field bounds across UI, validation and storage. */
export const SECURITY_FIELD_RULES: readonly SecurityFieldRule[] = [
  {
    key: "sessionTimeoutMinutes",
    label: "Session timeout (minutes)",
    errorLabel: "Session timeout",
    min: 5,
    max: 480,
  },
  {
    key: "passwordMinLength",
    label: "Minimum password length",
    errorLabel: "Password length",
    min: 8,
    max: 128,
  },
  {
    key: "passwordExpiryDays",
    label: "Password expiry (days)",
    errorLabel: "Password expiry",
    min: 0,
    max: 365,
    hint: "Use 0 for passwords that never expire under this local policy.",
  },
  {
    key: "maxLoginAttempts",
    label: "Maximum login attempts",
    errorLabel: "Login attempts",
    min: 3,
    max: 10,
  },
  {
    key: "lockoutDurationMinutes",
    label: "Lockout duration (minutes)",
    errorLabel: "Lockout duration",
    min: 5,
    max: 1440,
  },
];

export const SECURITY_SERVER_DEFAULTS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: "Access session lifetime", value: "15 minutes" },
  { label: "Refresh session lifetime", value: "7 days" },
  { label: "Password storage", value: "BCrypt salted hash" },
  { label: "Registration password minimum", value: "8 characters" },
];

export function isValidTicketPrefix(prefix: string): boolean {
  return TICKET_PREFIX_PATTERN.test(normalizeTicketPrefix(prefix));
}

export function normalizeTicketPrefix(prefix: string): string {
  return prefix.trim().toUpperCase();
}

/**
 * Mirrors the backend ticket number shape
 * `TKT-yyyyMMdd-<5 chars>` using the configured prefix and local date.
 */
export function formatTicketNumberPreview(
  prefix: string,
  date: Date = new Date(),
): string {
  const normalized = normalizeTicketPrefix(prefix) || "TKT";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${normalized}-${year}${month}${day}-${TICKET_PREVIEW_SAMPLE}`;
}

export function validateLogoFile(
  file: Pick<File, "type" | "size">,
): string | null {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return "Logo must be a PNG, JPG, or WebP image.";
  }
  if (file.size > MAX_LOGO_BYTES) {
    return "Logo must be 256 KB or smaller.";
  }
  return null;
}

export function isValidTimeZone(value: string): boolean {
  return TIMEZONE_OPTIONS.some((option) => option.value === value);
}

export function isValidLanguage(value: string): boolean {
  return LANGUAGE_OPTIONS.some((option) => option.value === value);
}

export function isValidLogoDataUrl(value: string): boolean {
  return (
    value.length <= MAX_LOGO_DATA_URL_LENGTH &&
    LOGO_DATA_URL_PATTERN.test(value)
  );
}

function validateIntegerRange(
  value: string,
  min: number,
  max: number,
  label: string,
): string | undefined {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return `${label} must be a whole number between ${min} and ${max}.`;
  }
  const parsed = Number(trimmed);
  if (parsed < min || parsed > max) {
    return `${label} must be a whole number between ${min} and ${max}.`;
  }
  return undefined;
}

export interface ValidateSettingsOptions {
  /** Active category IDs, when the directory has loaded. */
  activeCategoryIds?: readonly number[];
}

export function validateSystemSettings(
  settings: SystemSettings,
  options: ValidateSettingsOptions = {},
): SettingsErrors {
  const general: SettingsErrors["general"] = {};
  const appName = settings.general.appName.trim();
  if (!appName) {
    general.appName = "Application name is required.";
  } else if (appName.length < 2) {
    general.appName = "Application name must be at least 2 characters.";
  } else if (appName.length > 60) {
    general.appName = "Application name must be at most 60 characters.";
  }

  const companyName = settings.general.companyName.trim();
  if (!companyName) {
    general.companyName = "Company name is required.";
  } else if (companyName.length < 2) {
    general.companyName = "Company name must be at least 2 characters.";
  } else if (companyName.length > 100) {
    general.companyName = "Company name must be at most 100 characters.";
  }

  if (
    settings.general.logoDataUrl &&
    !isValidLogoDataUrl(settings.general.logoDataUrl)
  ) {
    general.logoDataUrl = "Logo must be a PNG, JPG, or WebP image.";
  }
  if (!isValidTimeZone(settings.general.timezone)) {
    general.timezone = "Select a valid timezone.";
  }
  if (!isValidLanguage(settings.general.language)) {
    general.language = "Select a valid language.";
  }

  const ticket: SettingsErrors["ticket"] = {};
  if (!isValidTicketPrefix(settings.ticket.prefix)) {
    ticket.prefix =
      "Use 2-6 uppercase letters or digits, starting with a letter.";
  }
  if (
    !(TICKET_PRIORITIES as readonly string[]).includes(
      settings.ticket.defaultPriority,
    )
  ) {
    ticket.defaultPriority = "Select a valid priority.";
  }
  if (settings.ticket.defaultCategoryId !== "") {
    if (/^[1-9]\d*$/.test(settings.ticket.defaultCategoryId)) {
      if (
        options.activeCategoryIds &&
        !options.activeCategoryIds.includes(
          Number(settings.ticket.defaultCategoryId),
        )
      ) {
        ticket.defaultCategoryId =
          "Selected category is no longer active. Choose another category.";
      }
    } else {
      ticket.defaultCategoryId = "Select a valid category.";
    }
  }
  if (settings.ticket.reopenEnabled) {
    const reopenError = validateIntegerRange(
      settings.ticket.reopenWindowDays,
      1,
      30,
      "Reopen window",
    );
    if (reopenError) {
      ticket.reopenWindowDays =
        "Enter a whole number between 1 and 30 days.";
    }
  }

  const security: SettingsErrors["security"] = {};
  for (const rule of SECURITY_FIELD_RULES) {
    const error = validateIntegerRange(
      settings.security[rule.key],
      rule.min,
      rule.max,
      rule.errorLabel,
    );
    if (error) security[rule.key] = error;
  }

  return { general, ticket, notification: {}, security };
}

const SECTION_ORDER: readonly SettingsTab[] = [
  "general",
  "ticket",
  "notification",
  "security",
];

export function getSettingsErrorCount(errors: SettingsErrors): number {
  return SECTION_ORDER.reduce(
    (total, section) => total + Object.keys(errors[section]).length,
    0,
  );
}

export function hasSettingsErrors(errors: SettingsErrors): boolean {
  return getSettingsErrorCount(errors) > 0;
}

export function firstInvalidSettingsSection(
  errors: SettingsErrors,
): SettingsTab | null {
  for (const section of SECTION_ORDER) {
    if (Object.keys(errors[section]).length > 0) return section;
  }
  return null;
}

function shallowEqual<T extends object>(left: T, right: T): boolean {
  const keys = Object.keys(left) as (keyof T)[];
  return keys.every((key) => left[key] === right[key]);
}

export function settingsEqual(
  left: SystemSettings,
  right: SystemSettings,
): boolean {
  return (
    shallowEqual(left.general, right.general) &&
    shallowEqual(left.ticket, right.ticket) &&
    shallowEqual(left.notification, right.notification) &&
    shallowEqual(left.security, right.security)
  );
}

export function getChangedSettingsSections(
  saved: SystemSettings,
  draft: SystemSettings,
): SettingsTab[] {
  const changed: SettingsTab[] = [];
  if (!shallowEqual(saved.general, draft.general)) changed.push("general");
  if (!shallowEqual(saved.ticket, draft.ticket)) changed.push("ticket");
  if (!shallowEqual(saved.notification, draft.notification)) {
    changed.push("notification");
  }
  if (!shallowEqual(saved.security, draft.security)) changed.push("security");
  return changed;
}

export function sectionLabel(section: SettingsTab): string {
  return SETTINGS_TABS.find((tab) => tab.id === section)?.label ?? section;
}

export function parsePositiveInteger(
  value: string | number,
  min: number,
  max: number,
): string | null {
  const raw = typeof value === "number" ? String(value) : value.trim();
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null;
  return String(parsed);
}
