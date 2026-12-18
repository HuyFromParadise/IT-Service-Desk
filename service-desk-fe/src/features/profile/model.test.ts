import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  getAccountStatusLabel,
  getEmployeeCode,
  getProfileRoleLabel,
  profileUpdateSchema,
  validateAvatarFile,
} from "./model";

describe("profileUpdateSchema", () => {
  it("accepts a trimmed name and an empty or valid phone", () => {
    expect(
      profileUpdateSchema.parse({ fullName: "  Grace Hopper  ", phone: "" }),
    ).toEqual({ fullName: "Grace Hopper", phone: "" });

    expect(
      profileUpdateSchema.parse({
        fullName: "Grace Hopper",
        phone: "+1 (555) 010-9999",
      }),
    ).toEqual({ fullName: "Grace Hopper", phone: "+1 (555) 010-9999" });
  });

  it("rejects a missing or too-short name and an invalid phone", () => {
    expect(
      profileUpdateSchema.safeParse({ fullName: " ", phone: "" }).success,
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({ fullName: "G", phone: "" }).success,
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        fullName: "Grace Hopper",
        phone: "abc",
      }).success,
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        fullName: "Grace Hopper",
        phone: "123",
      }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "OldPassword1",
    newPassword: "NewPassword2",
    confirmPassword: "NewPassword2",
  };

  it("accepts a valid password change", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("blocks a mismatched confirmation", () => {
    const result = changePasswordSchema.safeParse({
      ...valid,
      confirmPassword: "DifferentPassword3",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
      expect(result.error.issues[0]?.message).toBe("Passwords do not match");
    }
  });

  it("blocks reusing the current password and weak new passwords", () => {
    const same = changePasswordSchema.safeParse({
      currentPassword: "NewPassword2",
      newPassword: "NewPassword2",
      confirmPassword: "NewPassword2",
    });
    expect(same.success).toBe(false);
    if (!same.success) {
      expect(
        same.error.issues.some(
          (issue) =>
            issue.path[0] === "newPassword" &&
            issue.message ===
              "New password must be different from your current password",
        ),
      ).toBe(true);
    }

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "allletters",
        confirmPassword: "allletters",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "12345678",
        confirmPassword: "12345678",
      }).success,
    ).toBe(false);
  });
});

describe("profile display helpers", () => {
  it("labels roles, statuses and derives an employee code", () => {
    expect(getProfileRoleLabel(["ROLE_AGENT"])).toBe("Support Agent");
    expect(getProfileRoleLabel(["ROLE_EMPLOYEE"])).toBe("Employee");
    expect(getProfileRoleLabel(["ROLE_ADMIN", "ROLE_AGENT"])).toBe(
      "Administrator",
    );
    expect(getAccountStatusLabel("ACTIVE")).toBe("Active");
    expect(getAccountStatusLabel("INACTIVE")).toBe("Inactive");
    expect(getAccountStatusLabel("LOCKED")).toBe("Locked");

    expect(getEmployeeCode(11)).toBe("EMP-00011");
    expect(getEmployeeCode(11, "EMP-CUSTOM")).toBe("EMP-CUSTOM");
    expect(getEmployeeCode(11, "  ")).toBe("EMP-00011");
  });
});

describe("validateAvatarFile", () => {
  function file(type: string, size: number): File {
    const result = new File(["x"], "avatar", { type });
    Object.defineProperty(result, "size", { value: size });
    return result;
  }

  it("accepts PNG, JPEG and WebP images up to 2 MB", () => {
    expect(validateAvatarFile(file("image/png", 1024))).toBeNull();
    expect(validateAvatarFile(file("image/jpeg", 2 * 1024 * 1024))).toBeNull();
    expect(validateAvatarFile(file("image/webp", 1024))).toBeNull();
  });

  it("rejects other types and oversized files", () => {
    expect(validateAvatarFile(file("image/gif", 1024))).toBe(
      "Avatar must be a PNG, JPG, or WebP image.",
    );
    expect(validateAvatarFile(file("image/png", 2 * 1024 * 1024 + 1))).toBe(
      "Avatar must be 2 MB or smaller.",
    );
  });
});
