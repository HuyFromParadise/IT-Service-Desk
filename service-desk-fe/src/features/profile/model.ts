import { z } from "zod";
import { primaryRole, type AppRole } from "@/lib/permissions";
import type { UserStatus } from "@/types/api";

const PHONE_PATTERN = /^[+]?[\d\s().-]{7,20}$/;

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Full name is required")
    .min(2, "Full name must be at least 2 characters")
    .max(150, "Full name must be at most 150 characters"),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number must be at most 30 characters")
    .refine(
      (value) =>
        value.length === 0 ||
        (PHONE_PATTERN.test(value) &&
          value.replace(/\D/g, "").length >= 7),
      "Enter a valid phone number",
    ),
});

export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;
export type ProfileUpdateValues = z.output<typeof profileUpdateSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password must be at most 128 characters")
      .regex(/[A-Za-z]/, "Password must include a letter")
      .regex(/[0-9]/, "Password must include a number"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type ChangePasswordValues = z.output<typeof changePasswordSchema>;

const ROLE_LABEL: Record<AppRole, string> = {
  ADMIN: "Administrator",
  MANAGER: "Manager",
  AGENT: "Support Agent",
  EMPLOYEE: "Employee",
};

export function getProfileRoleLabel(roles: readonly string[]): string {
  return ROLE_LABEL[primaryRole(roles)];
}

const ACCOUNT_STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  LOCKED: "Locked",
};

export function getAccountStatusLabel(status: UserStatus): string {
  return ACCOUNT_STATUS_LABEL[status];
}

/**
 * The backend has no employee-code column yet. Derive a stable display code
 * from the account id, and prefer an explicit code when the API provides one.
 */
export function getEmployeeCode(
  userId: number,
  employeeCode?: string | null,
): string {
  const explicit = employeeCode?.trim();
  if (explicit) return explicit;
  return `EMP-${String(userId).padStart(5, "0")}`;
}

const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function validateAvatarFile(file: Pick<File, "type" | "size">): string | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) {
    return "Avatar must be a PNG, JPG, or WebP image.";
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return "Avatar must be 2 MB or smaller.";
  }
  return null;
}
